import { Redirect, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import AuthBackground from "../../components/auth/AuthBackground";
import { AuthButton } from "../../components/auth/AuthButton";
import { AuthTitle } from "../../components/auth/AuthTitle";
import { ErrorText } from "../../components/auth/ErrorText";
import { FormField } from "../../components/auth/FormField";
import { newPasswordError } from "../../constants/password";
import { REGEX } from "../../constants/regex";
import { Colors } from "../../constants/theme/color";
import { useCurrentUser } from "../../providers/CurrentUserProvider";
import { ROUTES } from "../../routes/routes";
import {
  completePasswordReset,
  schoolEmail,
  sendPasswordReset,
  verifyPasswordReset,
} from "../../services/api/auth/passwordReset";

const palette = Colors.light;
const expired = "비밀번호 변경 시간이 만료되었습니다. 새 코드를 요청해주세요.";

function failureMessage(error) {
  if (error?.data?.code === "INVALID_PASSWORD_RESET_CODE")
    return "코드가 일치하지 않거나 만료되었습니다. 가장 최근에 받은 코드를 확인해주세요.";
  if (error?.status === 429) return "요청이 많습니다. 잠시 후 다시 시도해주세요.";
  if (error?.status === 400) return "입력한 내용을 확인해주세요.";
  if (error?.status === 0) return "서버 응답을 확인하지 못했습니다. 연결 상태를 확인해주세요.";
  return "요청을 처리하지 못했습니다. 잠시 후 다시 시도해주세요.";
}

export default function PasswordResetScreen() {
  const { status, error } = useCurrentUser();
  if (status === "authenticated") return <Redirect href={ROUTES.HOME} />;
  if (status === "restoring" && !error)
    return <ActivityIndicator accessibilityLabel="로그인 확인 중" />;
  return <ResetForm />;
}

function ResetForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [step, setStep] = useState("send");
  const [proof, setProof] = useState(null);
  const [delivery, setDelivery] = useState(null);
  const [now, setNow] = useState(Date.now);
  const [pending, setPending] = useState(null);
  const [error, setError] = useState(null);
  const request = useRef(null);
  const address = schoolEmail(email);
  const retryAt = delivery?.email === address ? delivery.retryAt : 0;
  const seconds = Math.max(0, Math.ceil((retryAt - now) / 1000));
  const passwordError = password ? newPasswordError(password) : null;
  const mismatch = confirm && confirm !== password ? "새 비밀번호가 일치하지 않습니다." : null;
  const validity =
    proof?.expiresIn % 60 === 0 ? proof.expiresIn / 60 + "분" : proof?.expiresIn + "초";
  const invalid =
    step === "send"
      ? !address || seconds > 0
      : step === "verify"
        ? !REGEX.VERIFICATION_CODE.test(code)
        : !password || !!passwordError || !confirm || !!mismatch;

  const restart = useCallback(() => {
    request.current?.abort();
    request.current = null;
    setPending(null);
    setProof(null);
    setCode("");
    setPassword("");
    setConfirm("");
    setError(null);
    setStep("send");
  }, []);

  useFocusEffect(
    useCallback(
      () => () => {
        restart();
        setDelivery(null);
        setEmail("");
      },
      [restart]
    )
  );

  // 메일 앱에서 돌아올 때도 실제 경과 시간에 맞게 버튼과 만료 안내를 갱신한다.
  useEffect(() => {
    if (pending || (!proof && !retryAt)) return;
    let timer;
    function update() {
      clearTimeout(timer);
      const time = Date.now();
      setNow(time);
      const remaining = (proof?.expiresAt ?? retryAt) - time;
      if (remaining > 0) {
        timer = setTimeout(update, proof ? remaining : Math.min(remaining, 1000));
      } else if (proof && !request.current) {
        restart();
        setError(expired);
      }
    }
    const listener = AppState.addEventListener("change", state => {
      if (state === "active") update();
    });
    update();
    return () => {
      clearTimeout(timer);
      listener.remove();
    };
  }, [proof, pending, restart, retryAt]);

  async function submit(action) {
    if (request.current || (action === step && invalid)) return;
    if (action === "send" && Date.now() < retryAt) return;
    if (action === "complete" && (!proof || Date.now() >= proof.expiresAt)) {
      restart();
      setError(expired);
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    const { signal } = controller;
    setPending(action);
    setError(null);
    try {
      if (action === "send") {
        await sendPasswordReset(address, signal);
        if (signal.aborted) return;
        const time = Date.now();
        setNow(time);
        setDelivery({ email: address, retryAt: time + 60000, resent: step === "verify" });
        setCode("");
        setStep("verify");
      } else if (action === "verify") {
        const result = await verifyPasswordReset(address, code, signal);
        if (signal.aborted) return;
        setCode("");
        setProof(result);
        setStep("complete");
      } else {
        await completePasswordReset(address, proof.resetToken, password, signal);
        if (signal.aborted) return;
        restart();
        setDelivery(null);
        setEmail("");
        setStep("done");
      }
    } catch (reason) {
      if (signal.aborted) return;
      if (action === "complete" && reason?.data?.code === "INVALID_PASSWORD_RESET_CODE") {
        restart();
        setError(expired);
      } else setError(failureMessage(reason));
    } finally {
      if (request.current === controller) {
        request.current = null;
        setPending(null);
      }
    }
  }

  const login = () => {
    request.current?.abort();
    router.dismissTo(ROUTES.LOGIN);
  };
  const busy = pending !== null;
  const field = { palette, editable: !busy, autoComplete: "off" };
  const resend = seconds > 0 ? "코드 다시 받기 (" + seconds + "초)" : "코드 다시 받기";
  return (
    <View style={styles.container}>
      <AuthBackground />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.card}>
            <AuthTitle>{step === "complete" ? "새 비밀번호 설정" : "비밀번호 찾기"}</AuthTitle>
            {step === "done" ? (
              <>
                <Text style={styles.help} accessibilityLiveRegion="polite">
                  비밀번호를 변경했습니다. 새 비밀번호로 로그인해주세요.
                </Text>
                <AuthButton title="로그인으로 돌아가기" onPress={login} />
              </>
            ) : (
              <>
                {step === "send" ? (
                  <>
                    <Text style={styles.help}>
                      가입할 때 사용한 학교 이메일로 인증번호 6자리를 요청하세요.
                    </Text>
                    <FormField
                      {...field}
                      key="email"
                      label="학교 이메일"
                      accessibilityLabel="학교 이메일"
                      value={email}
                      onChangeText={setEmail}
                      keyboardType="email-address"
                      placeholder="student@dgsw.hs.kr"
                      error={email && !address ? "@dgsw.hs.kr 이메일을 입력해주세요." : null}
                    />
                  </>
                ) : (
                  <Text style={styles.address}>{address}</Text>
                )}
                {step === "verify" && (
                  <>
                    <Text accessibilityLiveRegion="polite" style={styles.help}>
                      {delivery.resent ? "재전송을 요청했습니다. " : ""}
                      가입된 이메일이면 인증번호를 보냅니다. 가장 최근에 받은 코드를 10분 안에
                      입력해주세요.
                    </Text>
                    <FormField
                      {...field}
                      key="code"
                      label="인증번호"
                      accessibilityLabel="인증번호"
                      value={code}
                      onChangeText={setCode}
                      keyboardType="number-pad"
                      placeholder="숫자 6자리"
                      maxLength={6}
                    />
                  </>
                )}
                {step === "complete" && (
                  <>
                    <Text style={styles.help} accessibilityLiveRegion="polite">
                      코드가 확인되었습니다. {validity} 안에 영문, 숫자, 특수문자를 포함한 8~72자로
                      설정해주세요.
                    </Text>
                    <FormField
                      {...field}
                      key="new"
                      label="새 비밀번호"
                      accessibilityLabel="새 비밀번호"
                      value={password}
                      onChangeText={setPassword}
                      secureTextEntry
                      error={passwordError}
                    />
                    <FormField
                      {...field}
                      key="confirm"
                      label="새 비밀번호 확인"
                      accessibilityLabel="새 비밀번호 확인"
                      value={confirm}
                      onChangeText={setConfirm}
                      secureTextEntry
                      error={mismatch}
                    />
                  </>
                )}
                <ErrorText message={error} />
                <AuthButton
                  title={
                    step === "send"
                      ? seconds
                        ? resend
                        : "코드 받기"
                      : step === "verify"
                        ? "코드 확인"
                        : "비밀번호 변경"
                  }
                  onPress={() => submit(step)}
                  disabled={busy || invalid}
                  loading={pending === step}
                />
                {step === "verify" && (
                  <Pressable
                    accessibilityRole="button"
                    disabled={busy || seconds > 0}
                    style={styles.action}
                    onPress={() => submit("send")}
                  >
                    <Text style={seconds ? styles.help : styles.link}>
                      {pending === "send" ? "다시 요청하는 중…" : resend}
                    </Text>
                  </Pressable>
                )}
                {step !== "send" && (
                  <Pressable
                    accessibilityRole="button"
                    disabled={busy}
                    style={styles.action}
                    onPress={restart}
                  >
                    <Text style={styles.link}>이메일 다시 입력</Text>
                  </Pressable>
                )}
                <Pressable accessibilityRole="button" style={styles.action} onPress={login}>
                  <Text style={styles.link}>로그인으로 돌아가기</Text>
                </Pressable>
              </>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: palette.background },
  scroll: { flexGrow: 1, justifyContent: "center", alignItems: "center", padding: 20 },
  card: {
    width: "100%",
    maxWidth: 400,
    padding: 22,
    borderRadius: 24,
    backgroundColor: palette.surfaceElevated,
    gap: 14,
  },
  help: { fontSize: 15, color: palette.textSecondary, lineHeight: 22 },
  address: { fontSize: 15, fontWeight: "600", color: palette.textPrimary },
  action: { minHeight: 44, alignItems: "center", justifyContent: "center" },
  link: { fontSize: 15, fontWeight: "600", color: palette.textPrimary },
});
