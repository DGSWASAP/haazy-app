import { Redirect, useRouter } from "expo-router";
import { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import WordmarkD from "../../../assets/images/wordmark-deco.svg";
import AuthBackground from "../../components/auth/AuthBackground";
import { AuthButton } from "../../components/auth/AuthButton";
import { AuthTitle } from "../../components/auth/AuthTitle";
import { ErrorText } from "../../components/auth/ErrorText";
import { FormField } from "../../components/auth/FormField";
import { styles } from "../../components/auth/styles";
import { REGEX } from "../../constants/regex";
import { Colors } from "../../constants/theme/color";
import { useColorScheme } from "../../hooks/useColorScheme";
import { ROUTES } from "../../routes/routes";
import { useCurrentUser } from "../../providers/CurrentUserProvider";
import { login } from "../../services/api/auth/auth";

// Validation constants
const PASSWORD_MIN_LENGTH = 8;
const EMAIL_REGEX = REGEX.EMAIL; // 이메일 형식 조건 example1234@exam.com

/**
 * 로그인 화면
 * 아이디(이메일)와 비밀번호를 입력받아 백엔드 인증을 수행합니다.
 *
 * @returns {JSX.Element} Login screen component
 */
export default function Login() {
  const router = useRouter();
  const { status, error: profileError } = useCurrentUser();
  const restoring = status === "restoring" && !profileError;
  const scheme = useColorScheme() ?? "light";
  const palette = Colors[scheme];

  // Form state
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  // Form validation errors
  const emailError = email && !EMAIL_REGEX.test(email) ? "유효하지 않은 이메일입니다" : null;
  const passwordError = password
    ? password.length < PASSWORD_MIN_LENGTH
      ? `비밀번호는 ${PASSWORD_MIN_LENGTH}자 이상`
      : null
    : null;

  // Form is valid when all fields are filled and no errors
  const isValid = email && password && !emailError && !passwordError;

  /**
   * 로그인 요청 핸들러
   * 사용자 인증 후 토큰을 SecureStore에 저장합니다.
   */
  const handleSubmit = async () => {
    if (!isValid || submitting || restoring) return;
    setError(null);
    setSubmitting(true);

    try {
      await login(email, password);
    } catch (error) {
      // 에러 처리
      if (error.status === 401) {
        setError("이메일 또는 비밀번호가 일치하지 않습니다");
      } else {
        setError(error.message || "로그인에 실패했습니다");
      }
      console.error("Login error:", error);
    } finally {
      setSubmitting(false);
    }
  };

  if (status === "authenticated") return <Redirect href={ROUTES.HOME} />;

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: palette.background }]}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <AuthBackground />

      <View style={styles.logo_container}>
        <WordmarkD style={styles.logo} />
      </View>
      <View>
        <View style={styles.title_container}>
          <AuthTitle>Sign in to your account.</AuthTitle>
        </View>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.form_container}>
            <FormField
              label="이메일"
              value={email}
              onChangeText={value => setEmail(value.trim(" "))}
              placeholder="test@dgsw.hs.kr"
              keyboardType="email-address"
              error={emailError}
            />

            <FormField
              label="비밀번호"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              placeholder="••••••••"
              error={passwordError}
            />
          </View>

          <View style={styles.confirm_container}>
            <View style={styles.error_container}>
              <ErrorText message={error || profileError?.message} />
            </View>
            <AuthButton
              title="로그인"
              onPress={handleSubmit}
              loading={submitting || restoring}
              disabled={!isValid || submitting || restoring}
            />

            <View style={styles.footer}>
              <Text style={[styles.footerText, { color: palette.textPrimary }]}>
                계정이 존재하지 않나요?{" "}
              </Text>
              <TouchableOpacity
                onPress={() => {
                  router.push(ROUTES.EMAIL_VERIFICATION);
                }}
              >
                <Text style={[styles.footerText, styles.link]}>회원가입</Text>
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
}
