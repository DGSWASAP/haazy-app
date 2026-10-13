import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text } from "react-native";
import { ErrorText } from "../src/components/ErrorText";
import { FormField } from "../src/components/FormField";
import { PrimaryButton } from "../src/components/PrimaryButton";
import { login } from "../src/services/auth";
export default function Login() {
    const router = useRouter();
    const pending = useRef(false);
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    async function submit() {
        if (pending.current) return;
        pending.current = true;
        setBusy(true);
        setError("");
        try {
            await login(email, password);
            router.replace("/home");
        } catch (e) {
            setError(e.message);
        } finally {
            pending.current = false;
            setBusy(false);
        }
    }
    return (
        <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
            <ScrollView
                contentContainerStyle={{ padding: 24, paddingTop: 60 }}
                keyboardShouldPersistTaps="handled"
            >
                <Text style={{ fontSize: 32, marginBottom: 24 }}>로그인</Text>
                <FormField
                    label="이메일"
                    value={email}
                    onChangeText={setEmail}
                    keyboardType="email-address"
                />
                <FormField
                    label="비밀번호"
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry
                />
                <ErrorText message={error} />
                <PrimaryButton
                    title="로그인"
                    loading={busy}
                    disabled={!email.trim() || !password}
                    onPress={submit}
                />
                <Text
                    accessibilityRole="link"
                    onPress={() => router.push("/signup")}
                    style={{ marginTop: 24 }}
                >
                    회원가입
                </Text>
            </ScrollView>
        </KeyboardAvoidingView>
    );
}
