import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { AuthButton } from "../../../src/components/auth/AuthButton";
import { ErrorText } from "../../../src/components/auth/ErrorText";
import { FormField } from "../../../src/components/auth/FormField";
import { styles } from "../../../src/components/auth/styles";
import { API_ENDPOINTS } from "../../../src/constants/api";
import { IMAGES } from "../../../src/constants/images";
import { REGEX } from "../../../src/constants/regex";
import { Colors, SEMANTIC } from "../../../src/constants/theme/color";
import { useColorScheme } from "../../../src/hooks/useColorScheme";
import { ROUTES } from "../../../src/routes/routes";
import { api } from "../../../src/services/api/api";

const EMAIL_REGEX = REGEX.EMAIL;
const VERIFICATION_CODE_REGEX = REGEX.VERIFICATION_CODE ?? /^\d{6}$/;

/**
 * 이메일 입력 및 인증 화면
 * 이메일을 입력받고 인증번호를 확인하여 인증 토큰을 발급받은 후 회원가입 정보 입력 화면으로 전달합니다.
 *
 * @returns {JSX.Element} EmailVerification screen component
 */
export default function EmailVerification() {
  const router = useRouter();
  const scheme = useColorScheme() ?? "light";
  const palette = Colors[scheme];

  // Email verification state
  const [email, setEmail] = useState("");
  const [verificationCode, setVerificationCode] = useState("");
  const [emailVerificationToken, setEmailVerificationToken] = useState("");
  const [isCodeSent, setIsCodeSent] = useState(false);
  const [isEmailVerified, setIsEmailVerified] = useState(false);
  const [sendingCode, setSendingCode] = useState(false);
  const [confirmingCode, setConfirmingCode] = useState(false);
  const [verificationError, setVerificationError] = useState(null);
  const [verificationSuccess, setVerificationSuccess] = useState(null);
  const [timer, setTimer] = useState(0);

  // Timer effect for verification code expiration
  useEffect(() => {
    let interval = null;
    if (isCodeSent && !isEmailVerified && timer > 0) {
      interval = setInterval(() => {
        setTimer(prev => prev - 1);
      }, 1000);
    } else if (timer === 0 && isCodeSent && !isEmailVerified) {
      setVerificationError("인증번호 유효 시간이 만료되었습니다. 다시 요청해주세요.");
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isCodeSent, isEmailVerified, timer]);

  // Format seconds to MM:SS
  const formatTimer = seconds => {
    const min = Math.floor(seconds / 60);
    const sec = seconds % 60;
    return `${min.toString().padStart(2, "0")}:${sec.toString().padStart(2, "0")}`;
  };

  // Validation
  const emailError = email && !EMAIL_REGEX.test(email) ? "유효하지 않은 이메일입니다" : null;

  /**
   * 이메일 입력 변경 핸들러
   * 이메일이 수정되면 인증 상태를 초기화합니다.
   */
  const handleEmailChange = value => {
    const trimmed = value.trim();
    setEmail(trimmed);
    if (isEmailVerified || isCodeSent) {
      setIsEmailVerified(false);
      setIsCodeSent(false);
      setEmailVerificationToken("");
      setVerificationCode("");
      setVerificationError(null);
      setVerificationSuccess(null);
      setTimer(0);
    }
  };

  /**
   * 이메일 인증번호 전송 핸들러
   */
  const handleSendCode = async () => {
    if (!email || emailError || sendingCode || isEmailVerified) return;

    setVerificationError(null);
    setVerificationSuccess(null);
    setSendingCode(true);

    try {
      const endpoint = API_ENDPOINTS.VERIFY.EMAIL_SEND;
      await api.post(endpoint, { email });
      setIsCodeSent(true);
      setTimer(60); // 1분
      setVerificationSuccess("인증번호가 전송되었습니다. 이메일을 확인해주세요.");
    } catch (err) {
      if (err.status === 400) {
        setVerificationError(err.message || "올바른 이메일 주소를 입력해주세요.");
      } else {
        setVerificationError(
          err.message || "인증번호 발송에 실패했습니다. 잠시 후 다시 시도해주세요."
        );
      }
      console.log("Email verification send error:", err);
    } finally {
      setSendingCode(false);
    }
  };

  /**
   * 이메일 인증번호 확인 핸들러
   */
  const handleConfirmCode = async () => {
    if (
      !verificationCode ||
      !VERIFICATION_CODE_REGEX.test(verificationCode) ||
      confirmingCode ||
      isEmailVerified
    ) {
      return;
    }

    if (timer <= 0) {
      setVerificationError("인증번호 유효 시간이 만료되었습니다. 다시 요청해주세요.");
      return;
    }

    setVerificationError(null);
    setConfirmingCode(true);

    try {
      const endpoint = API_ENDPOINTS.VERIFY.EMAIL_CONFIRM;
      const response = await api.post(endpoint, {
        email,
        code: verificationCode,
      });

      const token = response.verificationToken || response.data?.verificationToken;
      if (!token) {
        throw new Error("인증 토큰을 받지 못했습니다.");
      }

      setEmailVerificationToken(token);
      setIsEmailVerified(true);
      setVerificationSuccess("이메일 인증이 완료되었습니다.");
      setVerificationError(null);
    } catch (err) {
      if (err.status === 400) {
        setVerificationError(err.message || "인증번호가 일치하지 않거나 유효하지 않습니다.");
      } else {
        setVerificationError(err.message || "인증 확인에 실패했습니다.");
      }
      console.log("Email verification confirm error:", err);
    } finally {
      setConfirmingCode(false);
    }
  };

  /**
   * 다음 단계(회원가입 정보 입력)로 이동
   */
  const handleNext = () => {
    if (!isEmailVerified || !emailVerificationToken) return;

    router.push({
      pathname: ROUTES.SIGNUP,
      params: {
        email,
        emailVerificationToken,
      },
    });
  };

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: palette.background }]}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View style={styles.logo_container}>
        <Image source={IMAGES.LOGO} style={styles.logo} />
      </View>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {/* 이메일 입력 + 인증요청 / 인증완료 버튼 */}
        <FormField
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
                onPress={() => {
                  setIsEmailVerified(false);
                  setIsCodeSent(false);
                  setEmailVerificationToken("");
                  setVerificationCode("");
                  setVerificationSuccess(null);
                }}
              >
                <Text style={localStyles.verifiedText}>인증완료 ✕</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={[
                  localStyles.inlineButton,
                  (!email || emailError || sendingCode) && localStyles.inlineButtonDisabled,
                ]}
                onPress={handleSendCode}
                disabled={!email || Boolean(emailError) || sendingCode}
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

        {/* 이메일 인증 안내/성공 메시지 */}
        {verificationSuccess ? (
          <Text style={localStyles.verificationSuccessText}>{verificationSuccess}</Text>
        ) : null}

        <AuthButton
          title="다음"
          onPress={handleNext}
          disabled={!isEmailVerified || !emailVerificationToken}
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
