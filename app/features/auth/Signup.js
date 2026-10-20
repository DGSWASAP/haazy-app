import { Image } from "expo-image";
import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import {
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
import { Colors } from "../../../src/constants/theme/color";
import { useColorScheme } from "../../../src/hooks/useColorScheme";
import { ROUTES } from "../../../src/routes/routes";
import { api } from "../../../src/services/api/api";

// Validation constants
const PASSWORD_MIN_LENGTH = 8;
const NAME_REGEX = REGEX.NAME; // 한글만 허용
const PASSWORD_REGEX = REGEX.PASSWORD;

/**
 * 회원가입 상세 정보 입력 화면
 * 이메일 인증 완료 후 이름과 비밀번호를 입력받아 최종 계정을 생성합니다.
 *
 * @returns {JSX.Element} Signup screen component
 */
export default function Signup() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const scheme = useColorScheme() ?? "light";
  const palette = Colors[scheme];

  const email = typeof params.email === "string" ? params.email : "";
  const emailVerificationToken =
    typeof params.emailVerificationToken === "string" ? params.emailVerificationToken : "";

  // Form state
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  // Form validation errors
  const nameError = name
    ? !NAME_REGEX.test(name)
      ? "이름은 한글로 작성해주세요"
      : name.length < 2 || name.length > 5
        ? "이름은 2자 이상 5자 이내로 작성해주세요"
        : null
    : null;

  const passwordError = password
    ? password.length < PASSWORD_MIN_LENGTH
      ? `비밀번호는 ${PASSWORD_MIN_LENGTH}자 이상`
      : !PASSWORD_REGEX.test(password)
        ? "비밀번호에 영문, 숫자, 특수문자를 각각 포함해주세요"
        : null
    : null;

  const confirmError =
    passwordConfirm && password !== passwordConfirm ? "비밀번호가 일치하지 않습니다" : null;

  // Form is valid when email token exists, all fields are filled, and no errors
  const isValid =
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
    if (!isValid || submitting) return;

    setError(null);
    setSubmitting(true);

    try {
      const response = await api.post(API_ENDPOINTS.SIGNUP, {
        email,
        emailVerificationToken,
        password,
        name,
        nickname: name,
      });

      console.log("Signup successful:", response);

      // 성공 시 로그인 화면으로 이동
      if (router.canDismiss()) {
        router.dismissAll();
      }
      router.replace(ROUTES.LOGIN);
    } catch (err) {
      if (err.status === 409) {
        setError("이미 존재하는 계정입니다");
      } else {
        setError(err.message || "회원가입에 실패했습니다");
      }
      console.error("Signup error:", err);
    } finally {
      setSubmitting(false);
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
      {/* 뒤로가기 버튼 */}
      <TouchableOpacity
        style={localStyles.backButton}
        onPress={() => router.dismissTo(ROUTES.EMAIL_VERIFICATION)}
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
      >
        <Text style={[localStyles.backButtonText, { color: palette.textPrimary }]}>←</Text>
      </TouchableOpacity>

      <View style={styles.logo_container}>
        <Image source={IMAGES.WORDMARK_D} style={styles.logo} contentFit="contain" />
      </View>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {/* 인증 완료된 이메일 (읽기 전용) */}
        <FormField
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
          label="이름"
          value={name}
          onChangeText={value => setName(value.trim())}
          placeholder="홍길동"
          error={nameError}
        />

        <FormField
          label="비밀번호"
          value={password}
          onChangeText={value => setPassword(value.trim())}
          secureTextEntry
          placeholder="••••••••"
          error={passwordError}
        />

        <FormField
          label="비밀번호 확인"
          value={passwordConfirm}
          onChangeText={setPasswordConfirm}
          secureTextEntry
          placeholder="••••••••"
          error={confirmError}
        />
        <ErrorText message={error} />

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
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const localStyles = StyleSheet.create({
  backButton: {
    position: "absolute",
    top: Platform.OS === "ios" ? 60 : 30,
    left: 24,
    zIndex: 10,
    padding: 8,
  },
  backButtonText: {
    fontSize: 24,
    fontWeight: "600",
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
});
