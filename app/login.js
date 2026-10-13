import { useRouter } from "expo-router";
import * as SecureStore from "expo-secure-store";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { ErrorText } from "../src/components/ErrorText";
import { FormField } from "../src/components/FormField";
import { PrimaryButton } from "../src/components/PrimaryButton";
import { Colors, SEMANTIC } from "../src/constants/color";
import { STORAGE_KEYS } from "../src/constants/storageKeys";
import { useColorScheme } from "../src/hooks/useColorScheme";
import { api } from "../src/services/api";
import { API_ENDPOINTS } from "../src/constants/api";
/**
 * 로그인 화면
 * 이메일과 비밀번호를 입력받아 백엔드 인증을 수행합니다.
 */
export default function Login() {
    const router = useRouter();
    const scheme = useColorScheme() ?? "light";
    const palette = Colors[scheme];

    // TODO: 이메일 UI 및 post 추가
    // const [email, setEmail] = useState('');
    // const emailError = email && !REGEX.EMAIL ? '올바른 이메일 형식이 아닙니다' : null;
    const [userId, setUserId] = useState("");
    const [password, setPassword] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState(null);

    // TODO: 이메일 형식 추가 시 이메일 조건 수정 필요
    const isValid = !(password && userId && password.length >= 8);

    const handleSubmit = async () => {
        setError(null);
        setSubmitting(true);

        try {
            /**
             * @type {axios.AxiosResponse<any, {userId: string, password: string}, {}, any>}
             */
            const response = await api.post(API_ENDPOINTS.LOGIN, {
                userId: userId,
                password: password,
            });

            // 응답에서 accessToken 추출
            const accessToken = response.accessToken;
            if (!accessToken) {
                throw new Error("서버 응답에 토큰이 없습니다.");
            }

            // 토큰을 SecureStore에 저장
            if (Platform.OS === "web") {
                globalThis.localStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN, accessToken);
            } else {
                await SecureStore.setItemAsync(STORAGE_KEYS.ACCESS_TOKEN, accessToken);
            }
            setUserId("");
            setPassword("");

            // 로그인 성공 - 원하는 화면으로 이동
            console.log("Login successful");
            router.replace("/home");
        } catch (error) {
            // api 인터셉터에서 처리된 에러

            const errorMessage = error.message || "로그인에 실패했습니다.";
            setError(errorMessage);
            console.log("Login error:", error);
        } finally {
            setSubmitting(false);
        }
    };

    /* Token이 SecureStore에 존재하는지 확인하는 함수 */
    // const checkingToken = async () => {
    //     const token = await SecureStore.getItemAsync(STORAGE_KEYS.ACCESS_TOKEN);
    //     console.log(token);
    // };

    return (
        <KeyboardAvoidingView
            style={[styles.container, { backgroundColor: palette.background }]}
            behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
            <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
                <Text style={[styles.title, { color: palette.textPrimary }]}>로그인</Text>

                {/* 이메일 폼 */}
                {/* <FormField
                    label="이메일"
                    value={email}
                    onChangeText={setEmail}
                    placeholder="you@example.com"
                    keyboardType="email-address"
                /> */}

                <FormField
                    label="아이디"
                    value={userId}
                    onChangeText={setUserId}
                    placeholder="user123"
                />

                {/* 비밀번호 폼 */}
                <FormField
                    label="비밀번호"
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry
                    placeholder="password"
                />

                <ErrorText message={error} />

                <PrimaryButton
                    title="로그인"
                    onPress={handleSubmit}
                    loading={submitting}
                    disabled={isValid}
                />

                {/* 회원가입 화면으로 넘어가는 버튼 */}
                <View style={styles.footer}>
                    <Text style={[styles.footerText, { color: palette.textPrimary }]}>
                        계정이 없으신가요?{" "}
                        <Text
                            style={[styles.link, { color: SEMANTIC.primary }]}
                            onPress={() => router.replace("/signup")}
                            // route.replace -> 화면이 쌓이지 않는 구조
                        >
                            회원가입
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
