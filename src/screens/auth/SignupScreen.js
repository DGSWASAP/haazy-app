import { Redirect, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import WordmarkD from "../../../assets/images/wordmark-deco.svg";
import AuthBackground from "../../components/auth/AuthBackground";
import BackIcon from "../../components/BackIcon";
import { AuthButton } from "../../components/auth/AuthButton";
import { ErrorText } from "../../components/auth/ErrorText";
import { FormField } from "../../components/auth/FormField";
import { styles } from "../../components/auth/styles";
import { REGEX } from "../../constants/regex";
import { Colors } from "../../constants/theme/color";
import { ROUTES } from "../../routes/routes";
import { getPublicGuides } from "../../services/api/settings/guidesApi";
import { signup } from "../../services/api/auth/auth";
import { clearSignupVerification, getSignupVerification } from "../../services/signupVerification";

// Validation constants
const PASSWORD_MIN_LENGTH = 8;
const NAME_REGEX = REGEX.NAME;
const PASSWORD_REGEX = REGEX.PASSWORD;

/**
 * 회원가입 상세 정보 입력 화면
 * 이메일 인증 완료 후 이름과 비밀번호를 입력받아 최종 계정을 생성합니다.
 *
 * @returns {JSX.Element} Signup screen component
 */
export default function Signup() {
  const router = useRouter();
  const palette = Colors.light;

  const [verification, setVerification] = useState(getSignupVerification);
  const [submitting, setSubmitting] = useState(false);
  const focusedView = useRef(null);
  const pending = useRef(null);
  const linkAttempt = useRef(0);
  useFocusEffect(
    useCallback(() => {
      const view = {};
      focusedView.current = view;
      setVerification(getSignupVerification());
      setSubmitting(Boolean(pending.current));
      return () => {
        if (focusedView.current === view) focusedView.current = null;
      };
    }, [])
  );
  useEffect(() => {
    if (!verification) return;
    const timer = setTimeout(
      () => setVerification(getSignupVerification()),
      Math.min(2147483647, Math.max(0, verification.expiresAt - Date.now()))
    );
    return () => clearTimeout(timer);
  }, [verification]);
  const { email = "", emailVerificationToken = "" } = verification || {};

  const [policy, setPolicy] = useState(null);
  const [agreedVerification, setAgreedVerification] = useState(null);
  const agreed = Boolean(verification && agreedVerification === verification);
  const [policyError, setPolicyError] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const reload = () => {
    setAgreedVerification(null);
    setPolicy(null);
    setPolicyError(null);
    setAttempt(value => value + 1);
  };
  useEffect(() => {
    const controller = new AbortController();
    getPublicGuides(controller.signal)
      .then(({ terms, termsVersion }) => {
        if (controller.signal.aborted) return;
        if (terms.status !== "CONFIGURED" || !termsVersion) {
          setPolicyError("가입에 필요한 이용약관 버전을 확인할 수 없습니다.");
          return;
        }
        setPolicy({ url: terms.url, version: termsVersion });
      })
      .catch(() => {
        if (!controller.signal.aborted) setPolicyError("이용약관을 불러오지 못했습니다.");
      });
    return () => controller.abort();
  }, [attempt]);

  // Form state
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [error, setError] = useState(null);

  // Form validation errors
  const nameError =
    name && !NAME_REGEX.test(name.trim()) ? "이름은 공백이 아닌 1~30자로 작성해주세요" : null;
  const passwordError = password
    ? password.length < PASSWORD_MIN_LENGTH || password.length > 72
      ? "비밀번호는 8~72자로 작성해주세요"
      : !PASSWORD_REGEX.test(password)
        ? "비밀번호에 영문, 숫자, 특수문자를 각각 포함해주세요"
        : null
    : null;

  const confirmError =
    passwordConfirm && password !== passwordConfirm ? "비밀번호가 일치하지 않습니다" : null;

  // Form is valid when email token exists, all fields are filled, and no errors
  const isValid =
    Boolean(policy && agreed) &&
    Boolean(email) &&
    Boolean(emailVerificationToken) &&
    password &&
    passwordConfirm &&
    name &&
    !nameError &&
    !passwordError &&
    !confirmError;

  /**
   * 회원가입 요청 핸들러
   * 성공 시 로그인 화면으로 이동합니다.
   */
  const handleSubmit = async () => {
    if (!isValid || pending.current || !focusedView.current) return;
    if (getSignupVerification() !== verification) {
      setVerification(null);
      return;
    }

    const request = { view: focusedView.current, verification };
    pending.current = request;
    linkAttempt.current += 1;
    const current = () =>
      focusedView.current === request.view && getSignupVerification() === request.verification;
    setError(null);
    setSubmitting(true);

    let signupStarted = false;
    try {
      const latest = await getPublicGuides();
      if (!current()) return;
      if (latest.terms.url !== policy.url || latest.termsVersion !== policy.version) {
        reload();
        setError("이용약관이 변경되었습니다. 새 약관을 확인해주세요.");
        return;
      }
      signupStarted = true;
      await signup({
        email,
        emailVerificationToken,
        password,
        name,
        nickname: name,
        termsVersion: policy.version,
      });

      if (!current()) return;
      clearSignupVerification();

      // 성공 시 로그인 화면으로 이동
      if (router.canDismiss()) {
        router.dismissAll();
      }
      router.replace(ROUTES.LOGIN);
    } catch (err) {
      if (!current()) return;
      if (signupStarted && err.data?.code === "VALIDATION_FAILED") {
        const latest = await getPublicGuides().catch(() => null);
        if (!current()) return;
        if (latest && (latest.terms.url !== policy.url || latest.termsVersion !== policy.version)) {
          reload();
          setError("이용약관을 다시 확인하고 동의해주세요.");
          return;
        }
      }
      if (err.status === 409) {
        setError("이미 존재하는 계정입니다");
      } else {
        setError(err.message || "회원가입에 실패했습니다");
      }
    } finally {
      if (pending.current === request) {
        pending.current = null;
        if (focusedView.current) setSubmitting(false);
      }
    }
  };

  if (!email || !emailVerificationToken) {
    return <Redirect href={ROUTES.EMAIL_VERIFICATION} />;
  }

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: palette.background }]}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <AuthBackground />
      {/* 뒤로가기 버튼 */}
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel="이메일 인증으로 돌아가기"
        style={styles.backButton}
        onPress={() => router.dismissTo(ROUTES.EMAIL_VERIFICATION)}
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
      >
        <BackIcon />
      </TouchableOpacity>

      <View style={styles.logo_container}>
        <WordmarkD style={styles.logo} />
      </View>
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.form_container}>
          {/* 인증 완료된 이메일 (읽기 전용) */}
          <FormField
            palette={palette}
            label="이메일"
            value={email}
            editable={false}
            rightElement={
              <View style={localStyles.verifiedBadge}>
                <Text style={localStyles.verifiedText}>인증완료</Text>
              </View>
            }
          />

          <FormField
            palette={palette}
            label="이름"
            value={name}
            onChangeText={setName}
            placeholder="홍길동"
            error={nameError}
          />

          <FormField
            palette={palette}
            label="비밀번호"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            placeholder="••••••••"
            error={passwordError}
          />

          <FormField
            palette={palette}
            label="비밀번호 확인"
            value={passwordConfirm}
            onChangeText={setPasswordConfirm}
            secureTextEntry
            placeholder="••••••••"
            error={confirmError}
          />
        </View>

        <View style={styles.confirm_container}>
          <View style={styles.footer}>
            {[
              ["terms", "서비스 이용약관"],
              ["privacy", "개인정보 처리방침"],
            ].map(([kind, title]) => (
              <TouchableOpacity
                key={kind}
                accessibilityRole="link"
                accessibilityLabel={title}
                accessibilityState={{ disabled: kind === "terms" && (!policy || submitting) }}
                disabled={kind === "terms" && (!policy || submitting)}
                onPress={async () => {
                  if (kind === "privacy") {
                    router.push({ pathname: ROUTES.GUIDES, params: { kind } });
                  } else if (policy && !pending.current && focusedView.current) {
                    const view = focusedView.current;
                    const attemptId = ++linkAttempt.current;
                    try {
                      await Linking.openURL(policy.url);
                    } catch {
                      if (focusedView.current !== view || linkAttempt.current !== attemptId) return;
                      reload();
                      setError("이용약관 링크를 열지 못했습니다.");
                    }
                  }
                }}
              >
                <Text style={[styles.footerText, styles.link]}>{title}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text>이용약관에서 아동 안전 관련 조항을 확인할 수 있습니다.</Text>
          <TouchableOpacity
            accessibilityRole="checkbox"
            accessibilityState={{ checked: agreed, disabled: !policy || submitting }}
            disabled={!policy || submitting}
            onPress={() => setAgreedVerification(agreed ? null : verification)}
          >
            <Text>{agreed ? "☑" : "☐"} 서비스 이용약관에 동의합니다 (필수)</Text>
          </TouchableOpacity>
          {policyError && <AuthButton title="이용약관 다시 불러오기" onPress={reload} />}
          <View style={styles.error_container}>
            <ErrorText message={policyError || error} />
          </View>
          <AuthButton
            title="회원가입"
            onPress={handleSubmit}
            loading={submitting}
            disabled={!isValid}
          />

          <View style={styles.footer}>
            <Text style={[styles.footerText, { color: palette.textPrimary }]}>
              이미 계정이 존재하나요?{" "}
            </Text>
            <TouchableOpacity
              onPress={() => {
                router.dismissTo(ROUTES.LOGIN);
              }}
            >
              <Text style={[styles.footerText, styles.link]}>로그인</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const localStyles = StyleSheet.create({
  verifiedBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    backgroundColor: "#F6FFED",
    borderColor: "#B7EB8F",
    borderWidth: 1,
    borderRadius: 12,
  },
  verifiedText: {
    color: "#52C41A",
    fontSize: 12,
    fontWeight: "600",
  },
});
