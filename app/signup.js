import { useRouter } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { ErrorText } from "../src/components/ErrorText";
import { FormField } from "../src/components/FormField";
import { PrimaryButton } from "../src/components/PrimaryButton";
import { API_ENDPOINTS } from "../src/constants/api";
import { Colors, SEMANTIC } from "../src/constants/color";
import { REGEX } from "../src/constants/regex";
import { useColorScheme } from "../src/hooks/useColorScheme";
import { api } from "../src/services/api";

const PASSWORD_MIN_LENGTH = 8;
// userId: 한글/영문/숫자만 허용 (특수문자 불가)
const USER_ID_REGEX = REGEX.USER_ID;
// name: 한글만 허용
const NAME_REGEX = /^[가-힣]+$/;
// password: 영문자, 숫자, 특수문자를 하나 이상 포함
const PASSWORD_REGEX = REGEX.PASSWORD;

/**
 * 회원가입 화면
 * 아이디, 이름, 비밀번호를 입력받아 계정을 생성합니다.
 */
export default function Signup() {
    const router = useRouter();
    const scheme = useColorScheme() ?? "light";
    const palette = Colors[scheme];

    const [userId, setUserId] = useState("");
    const [password, setPassword] = useState("");
    const [name, setName] = useState("");
    const [passwordConfirm, setPasswordConfirm] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState(null);

    // 유효성 검사 에러 메시지
    const idError = userId && !USER_ID_REGEX.test(userId) ? "아이디는 문자로 작성해주세요" : null;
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

    const isValid =
        userId &&
        password &&
        passwordConfirm &&
        name &&
        !idError &&
        !nameError &&
        !passwordError &&
        !confirmError;

    const handleSubmit = async () => {
        setError(null);
        setSubmitting(true);

        try {
            const response = await api.post(API_ENDPOINTS.SIGNUP, {
                userId,
                password,
                name,
                nickname: name,
            });

            console.log("Signup successful:", response);

            // 성공 시 로그인 화면으로 이동
            router.replace("/login");
        } catch (error) {
            // api 인터셉터에서 처리된 에러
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
            <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
                <Text style={[styles.title, { color: palette.textPrimary }]}>회원가입</Text>

                <FormField
                    label="아이디"
                    value={userId}
                    onChangeText={value => {
                        setUserId(value.trim());
                    }}
                    placeholder="문성준123"
                    error={idError}
                />
                <FormField
                    label="이름"
                    value={name}
                    onChangeText={value => {
                        setName(value.trim());
                    }}
                    placeholder="홍길동"
                    error={nameError}
                />
                <FormField
                    label="비밀번호"
                    value={password}
                    onChangeText={value => {
                        setPassword(value.trim());
                    }}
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

                <PrimaryButton
                    title="회원가입"
                    onPress={handleSubmit}
                    loading={submitting}
                    disabled={!isValid}
                />

                <View style={styles.footer}>
                    <Text style={[styles.footerText, { color: palette.textPrimary }]}>
                        이미 계정이 있나요?{" "}
                        <Text
                            style={[styles.link, { color: SEMANTIC.primary }]}
                            onPress={() => router.replace("/login")}
                        >
                            로그인
                        </Text>
                    </Text>
                </View>
            </ScrollView>
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1 },
    scroll: {
        padding: 24,
        paddingTop: 80,
    },
    title: {
        fontSize: 32,
        fontWeight: "bold",
        marginBottom: 32,
    },
    footer: {
        marginTop: 24,
        alignItems: "center",
    },
    footerText: {
        fontSize: 14,
    },
    link: {
        fontWeight: "600",
    },
});
