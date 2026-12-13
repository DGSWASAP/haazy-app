import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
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
import { Colors, SEMANTIC } from "../../constants/theme/color";
import { ROUTES } from "../../routes/routes";
import { confirmEmailVerification, sendEmailVerification } from "../../services/api/auth/auth";
import {
  clearSignupVerification,
  getSignupVerification,
  saveSignupVerification,
} from "../../services/signupVerification";

const EMAIL_REGEX = REGEX.EMAIL;
const VERIFICATION_CODE_REGEX = REGEX.VERIFICATION_CODE;

/**
 * 이메일 입력 및 인증 화면
 * 이메일을 입력받고 인증번호를 확인하여 인증 토큰을 발급받은 후 회원가입 정보 입력 화면으로 전달합니다.
 *
 * @returns {JSX.Element} EmailVerification screen component
 */
export default function EmailVerification() {
  const router = useRouter();
  const palette = Colors.light;

  const [email, setEmail] = useState("");
  const [verificationCode, setVerificationCode] = useState("");
  const [isCodeSent, setIsCodeSent] = useState(false);
  const [isEmailVerified, setIsEmailVerified] = useState(false);
  const [sendingCode, setSendingCode] = useState(false);
  const [confirmingCode, setConfirmingCode] = useState(false);
  const [verificationError, setVerificationError] = useState(null);
  const [verificationSuccess, setVerificationSuccess] = useState(null);
  const [deadline, setDeadline] = useState(0);
  const [now, setNow] = useState(Date.now);
  const generation = useRef(0);
  const pending = useRef(false);
  const [cooldowns, setCooldowns] = useState(() => new Map());
  const timer = Math.max(0, Math.ceil((deadline - now) / 1000));
  const coolingDown = (cooldowns.get(email) || 0) > now;

  useEffect(() => {
    clearSignupVerification();
    return () => {
      generation.current += 1;
    };
  }, []);
  useEffect(() => {
    const interval = setInterval(() => {
      const time = Date.now();
      setNow(time);
      if (isEmailVerified && !getSignupVerification()) {
        setIsEmailVerified(false);
        setIsCodeSent(false);
        setVerificationSuccess(null);
        setVerificationError("이메일 인증이 만료되었습니다. 다시 인증해주세요.");
      } else if (isCodeSent && !isEmailVerified && time >= deadline) {
        setVerificationError("인증번호 유효 시간이 만료되었습니다. 다시 요청해주세요.");
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [deadline, isCodeSent, isEmailVerified]);

  const formatTimer = seconds =>
    `${Math.floor(seconds / 60)
      .toString()
      .padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`;
  const emailError = email && !EMAIL_REGEX.test(email) ? "유효하지 않은 이메일입니다" : null;

  const handleEmailChange = value => {
    generation.current += 1;
    pending.current = false;
    clearSignupVerification();
    setEmail(value.trim());
    setIsEmailVerified(false);
    setIsCodeSent(false);
    setSendingCode(false);
    setConfirmingCode(false);
    setVerificationCode("");
    setVerificationError(null);
    setVerificationSuccess(null);
    setDeadline(0);
    setNow(Date.now());
  };

  const startCooldown = address => {
    const until = Date.now() + 60000;
    setCooldowns(previous => new Map(previous).set(address, until));
  };

  const handleSendCode = async () => {
    if (
      !email ||
      emailError ||
      pending.current ||
      isEmailVerified ||
      (cooldowns.get(email) || 0) > Date.now()
    )
      return;
    const requestId = ++generation.current;
    pending.current = true;
    const sentAt = Date.now();
    setSendingCode(true);
    setVerificationError(null);
    setVerificationSuccess(null);
    try {
      await sendEmailVerification(email);
      // Preserve this address's cooldown even if the user changed the input.
      startCooldown(email);
      if (requestId !== generation.current) return;
      setIsCodeSent(true);
      setVerificationCode("");
      setDeadline(sentAt + 60000);
      setNow(Date.now());
      setVerificationSuccess("인증번호가 전송되었습니다. 이메일을 확인해주세요.");
    } catch (error) {
      if (error.status === 429) startCooldown(email);
      if (requestId === generation.current)
        setVerificationError(error.message || "인증번호 발송에 실패했습니다.");
    } finally {
      if (requestId === generation.current) {
        pending.current = false;
        setSendingCode(false);
      }
    }
  };

  const handleConfirmCode = async () => {
    if (
      !VERIFICATION_CODE_REGEX.test(verificationCode) ||
      pending.current ||
      isEmailVerified ||
      !isCodeSent
    )
      return;
    if (Date.now() >= deadline) {
      setNow(Date.now());
      setVerificationError("인증번호 유효 시간이 만료되었습니다. 다시 요청해주세요.");
      return;
    }
    const requestId = generation.current;
    pending.current = true;
    setConfirmingCode(true);
    setVerificationError(null);
    try {
      const response = await confirmEmailVerification(email, verificationCode);
      if (requestId !== generation.current) return;
      saveSignupVerification(email, response);
      setIsEmailVerified(true);
      setVerificationSuccess("이메일 인증이 완료되었습니다.");
    } catch (error) {
      if (requestId === generation.current)
        setVerificationError(error.message || "인증 확인에 실패했습니다.");
    } finally {
      if (requestId === generation.current) {
        pending.current = false;
        setConfirmingCode(false);
      }
    }
  };

  const handleNext = () => {
    const verification = getSignupVerification();
    if (!isEmailVerified || !verification || verification.email !== email) {
      if (isEmailVerified) {
        setIsEmailVerified(false);
        setIsCodeSent(false);
        setVerificationError("이메일 인증이 만료되었습니다. 다시 인증해주세요.");
      }
      return;
    }
    router.push(ROUTES.SIGNUP);
  };

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: palette.background }]}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <AuthBackground />
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel="로그인으로 돌아가기"
        style={styles.backButton}
        onPress={() => (router.canGoBack() ? router.back() : router.replace(ROUTES.LOGIN))}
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
        <Text>학교 소속과 이메일 소유를 확인하기 위해 인증번호를 보냅니다.</Text>
        <Text
          accessibilityRole="link"
          onPress={() => router.push({ pathname: ROUTES.GUIDES, params: { kind: "privacy" } })}
        >
          개인정보 처리방침 보기
        </Text>
        {/* 이메일 입력 + 인증요청 / 인증완료 버튼 */}
        <FormField
          palette={palette}
          label="이메일"
          value={email}
          onChangeText={handleEmailChange}
          placeholder="test@dgsw.hs.kr"
          keyboardType="email-address"
          error={emailError}
          editable={!isEmailVerified}
          rightElement={
            isEmailVerified ? (
              <TouchableOpacity
                style={localStyles.verifiedBadge}
                onPress={() => handleEmailChange(email)}
              >
                <Text style={localStyles.verifiedText}>인증완료 ✕</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={[
                  localStyles.inlineButton,
                  (!email || emailError || sendingCode || confirmingCode || coolingDown) &&
                    localStyles.inlineButtonDisabled,
                ]}
                onPress={handleSendCode}
                disabled={
                  !email || Boolean(emailError) || sendingCode || confirmingCode || coolingDown
                }
              >
                {sendingCode ? (
                  <ActivityIndicator size="small" color="white" />
                ) : (
                  <Text
                    style={[
                      localStyles.inlineButtonText,
                      (!email || emailError) && localStyles.inlineButtonTextDisabled,
                    ]}
                  >
                    {isCodeSent ? "재전송" : "인증요청"}
                  </Text>
                )}
              </TouchableOpacity>
            )
          }
        />

        {/* 인증번호 입력 필드 (인증요청 후, 미완료 상태일 때 표시) */}
        {isCodeSent && !isEmailVerified ? (
          <FormField
            palette={palette}
            label={`인증번호 ${timer > 0 ? `(${formatTimer(timer)})` : "(시간만료)"}`}
            value={verificationCode}
            onChangeText={value => setVerificationCode(value.replace(/[^0-9]/g, "").slice(0, 6))}
            placeholder="6자리 숫자"
            keyboardType="number-pad"
            maxLength={6}
            error={verificationError}
            rightElement={
              <TouchableOpacity
                style={[
                  localStyles.inlineButton,
                  (verificationCode.length !== 6 || confirmingCode || timer === 0) &&
                    localStyles.inlineButtonDisabled,
                ]}
                onPress={handleConfirmCode}
                disabled={verificationCode.length !== 6 || confirmingCode || timer === 0}
              >
                {confirmingCode ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text
                    style={[
                      localStyles.inlineButtonText,
                      (verificationCode.length !== 6 || timer === 0) &&
                        localStyles.inlineButtonTextDisabled,
                    ]}
                  >
                    확인
                  </Text>
                )}
              </TouchableOpacity>
            }
          />
        ) : null}

        {!isCodeSent && <ErrorText message={verificationError} />}

        <View style={styles.confirm_container}>
          {/* 이메일 인증 안내/성공 메시지 */}
          {verificationSuccess ? (
            <Text style={localStyles.verificationSuccessText}>{verificationSuccess}</Text>
          ) : null}

          <AuthButton title="다음" onPress={handleNext} disabled={!isEmailVerified} />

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
  inlineButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: SEMANTIC.primaryBlue,
    borderRadius: 16,
    justifyContent: "center",
    alignItems: "center",
    minWidth: 68,
  },
  inlineButtonDisabled: {
    backgroundColor: SEMANTIC.disabled,
  },
  inlineButtonText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "600",
  },
  inlineButtonTextDisabled: {
    color: SEMANTIC.textDisabled,
  },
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
  verificationSuccessText: {
    color: SEMANTIC.success,
    fontSize: 13,
    fontWeight: "500",
    marginBottom: 8,
    marginTop: -8,
    paddingHorizontal: 6,
  },
});
