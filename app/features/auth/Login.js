import { useRouter } from "expo-router";
import * as SecureStore from "expo-secure-store";
import { useState } from "react";
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { AuthButton } from "../../../src/components/auth/AuthButton";
import { ErrorText } from "../../../src/components/auth/ErrorText";
import { FormField } from "../../../src/components/auth/FormField";
import { styles } from "../../../src/components/auth/styles";
import { API_ENDPOINTS } from "../../../src/constants/api";
import { Colors } from "../../../src/constants/color";
import { IMAGES } from "../../../src/constants/images";
import { REGEX } from "../../../src/constants/regex";
import { STORAGE_KEYS } from "../../../src/constants/storageKeys";
import { useColorScheme } from "../../../src/hooks/useColorScheme";
import { api } from "../../../src/services/api";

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
    setError(null);
    setSubmitting(true);

    try {
      const endpoint = API_ENDPOINTS.LOGIN.BASE;
      const response = await api.post(endpoint, {
        email,
        password,
      });

      // 응답에서 accessToken 추출
      const accessToken = response.accessToken || response.data?.accessToken;
      if (!accessToken) {
        throw new Error("서버 응답에 토큰이 없습니다.");
      }

      // 토큰을 SecureStore에 저장
      if (Platform.OS === "web") {
        globalThis.localStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN, accessToken);
      } else {
        await SecureStore.setItemAsync(STORAGE_KEYS.ACCESS_TOKEN, accessToken);
      }

      router.replace("/features/home/Home");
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

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: palette.background }]}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View style={styles.logo_container}>
        <Image source={IMAGES.LOGO} style={styles.logo} />
      </View>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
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
          onChangeText={value => setPassword(value.trim(" "))}
          secureTextEntry
          placeholder="••••••••"
          error={passwordError}
        />

        <ErrorText message={error} />

        <AuthButton
          title="로그인"
          onPress={handleSubmit}
          loading={submitting}
          disabled={!isValid}
        />

        <View style={styles.footer}>
          <Text style={[styles.footerText, { color: palette.textPrimary }]}>
            계정이 존재하지 않나요?{" "}
          </Text>
          <TouchableOpacity
            onPress={() => {
              router.replace("/features/auth/EmailVerification");
            }}
          >
            <Text style={[styles.footerText, styles.link]}>회원가입</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
