import { useRouter } from "expo-router";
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
import { AuthButton } from "../../src/components/auth/AuthButton";
import { ErrorText } from "../../src/components/auth/ErrorText";
import { FormField } from "../../src/components/auth/FormField";
import { styles } from "../../src/components/auth/styles";
import { API_ENDPOINTS } from "../../src/constants/api";
import { Colors } from "../../src/constants/color";
import { IMAGES } from "../../src/constants/images";
import { REGEX } from "../../src/constants/regex";
import { useColorScheme } from "../../src/hooks/useColorScheme";
import { api } from "../../src/services/api";

// Validation constants
const PASSWORD_MIN_LENGTH = 8;
// const USER_ID_REGEX = REGEX.USER_ID;
const NAME_REGEX = REGEX.NAME; // 한글만 허용
const PASSWORD_REGEX = REGEX.PASSWORD;
const EMAIL_REGEX = REGEX.EMAIL; // 이메일 형식 조건 example1234@exam.com

/**
 * 회원가입 화면
 * 아이디, 이름, 비밀번호를 입력받아 계정을 생성합니다.
 *
 * @returns {JSX.Element} Signup screen component
 */
export default function Signup() {
  const router = useRouter();
  const scheme = useColorScheme() ?? "light";
  const palette = Colors[scheme];

  // Form state
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  // Form validation errors
  const emailError = email && !EMAIL_REGEX.test(email) ? "유효하지 않은 이메일입니다" : null;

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

  // Form is valid when all fields are filled and no errors
  const isValid =
    email &&
    password &&
    passwordConfirm &&
    name &&
    !emailError &&
    !nameError &&
    !passwordError &&
    !confirmError;

  /**
   * 회원가입 요청 핸들러
   * 성공 시 로그인 화면으로 이동합니다.
   */
  const handleSubmit = async () => {
    setError(null);
    setSubmitting(true);

    try {
      const response = await api.post(API_ENDPOINTS.SIGNUP, {
        email,
        password,
        name,
        nickname: name,
      });

      console.log("Signup successful:", response);

      // 성공 시 로그인 화면으로 이동
      router.replace("./Login.js");
    } catch (error) {
      // 에러 처리
      if (error.status === 409) {
        setError("이미 존재하는 계정입니다");
      } else {
        setError(error.message || "회원가입에 실패했습니다");
      }
      console.error("Signup error:", error);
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
          error={emailError}
        />

        <FormField
          label="이름"
          value={name}
          onChangeText={value => setName(value.trim(" "))}
          placeholder="홍길동"
          error={nameError}
        />

        <FormField
          label="비밀번호"
          value={password}
          onChangeText={value => setPassword(value.trim(" "))}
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
              router.replace("./Login");
            }}
          >
            <Text style={[styles.footerText, styles.link]}>로그인</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
