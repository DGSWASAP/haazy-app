import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text } from "react-native";
import { FormField } from "../src/components/FormField";
import { PrimaryButton } from "../src/components/PrimaryButton";
import { ErrorText } from "../src/components/ErrorText";
import {
    checkEmail,
    sendEmailVerification,
    confirmEmailVerification,
    signup,
} from "../src/services/auth";
import { REGEX } from "../src/constants/regex";
export default function Signup() {
    const router = useRouter();
    const pending = useRef(false);
    const version = useRef(0);
    const [email, setEmail] = useState("");
    const [code, setCode] = useState("");
    const [password, setPassword] = useState("");
    const [confirm, setConfirm] = useState("");
    const [name, setName] = useState("");
    const [nickname, setNickname] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const [sentAt, setSentAt] = useState(0);
    const [verification, setVerification] = useState(null);
    const [now, setNow] = useState(Date.now());
    useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(timer);
    }, []);
    const emailValid = REGEX.EMAIL.test(email.trim()) && email.trim().length <= 254;
    const verified =
        verification && verification.email === email.trim() && verification.expiresAt > now;
    const cooldown = sentAt ? Math.max(0, Math.ceil((sentAt + 60000 - now) / 1000)) : 0;
    const valid =
        emailValid &&
        verified &&
        name.trim() &&
        name.trim().length <= 30 &&
        nickname.trim() &&
        nickname.trim().length <= 30 &&
        password.length >= 8 &&
        password.length <= 72 &&
        REGEX.PASSWORD.test(password) &&
        password === confirm;
    function changeEmail(value) {
        version.current++;
        setEmail(value);
        setVerification(null);
        setSentAt(0);
        setCode("");
        setNotice("");
    }
    async function run(task) {
        if (pending.current) return;
        pending.current = true;
        setBusy(true);
        setError("");
        try {
            await task(version.current);
        } catch (e) {
            setError(e.message);
        } finally {
            pending.current = false;
            setBusy(false);
        }
    }
    function send() {
        return run(async revision => {
            const value = email.trim();
            const result = await checkEmail(value);
            if (revision !== version.current) return;
            if (result.registered) throw new Error("이미 가입된 이메일입니다.");
            await sendEmailVerification(value);
            if (revision !== version.current) return;
            setSentAt(Date.now());
            setVerification(null);
            setNotice("인증번호를 발송했습니다. 1분 안에 입력해주세요.");
        });
    }
    function verify() {
        return run(async revision => {
            const value = email.trim();
            const result = await confirmEmailVerification(value, code);
            if (revision !== version.current) return;
            setVerification({
                email: value,
                token: result.verificationToken,
                expiresAt: Date.now() + result.expiresIn * 1000,
            });
            setNotice("이메일 인증이 완료됐습니다. 15분 안에 가입해주세요.");
        });
    }
    function submit() {
        if (!valid) return;
        return run(async () => {
            await signup({
                email,
                emailVerificationToken: verification.token,
                password,
                name,
                nickname,
            });
            router.replace("/login");
        });
    }
    return (
        <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
            <ScrollView
                contentContainerStyle={{ padding: 24, paddingTop: 40, gap: 12 }}
                keyboardShouldPersistTaps="handled"
            >
                <Text style={{ fontSize: 32 }}>회원가입</Text>
                <FormField
                    label="이메일"
                    value={email}
                    onChangeText={changeEmail}
                    keyboardType="email-address"
                />
                <PrimaryButton
                    title={cooldown ? `재발송 ${cooldown}초 후` : "인증번호 발송"}
                    disabled={!emailValid || cooldown > 0 || busy}
                    onPress={send}
                />
                <FormField
                    label="인증번호 (6자리)"
                    value={code}
                    onChangeText={setCode}
                    keyboardType="numeric"
                />
                <PrimaryButton
                    title="이메일 인증"
                    disabled={busy || !sentAt || cooldown === 0 || !/^\d{6}$/.test(code)}
                    onPress={verify}
                />
                <Text accessibilityLiveRegion="polite">
                    {notice}
                    {verification && !verified ? " 인증이 만료됐습니다. 다시 인증해주세요." : ""}
                </Text>
                <FormField label="이름 (최대 30자)" value={name} onChangeText={setName} />
                <FormField label="닉네임 (최대 30자)" value={nickname} onChangeText={setNickname} />
                <FormField
                    label="비밀번호 (8~72자, 영문·숫자·특수문자 포함)"
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry
                />
                <FormField
                    label="비밀번호 확인"
                    value={confirm}
                    onChangeText={setConfirm}
                    secureTextEntry
                />
                <ErrorText message={error} />
                <PrimaryButton title="회원가입" loading={busy} disabled={!valid} onPress={submit} />
                <Text accessibilityRole="link" onPress={() => router.replace("/login")}>
                    로그인으로 돌아가기
                </Text>
            </ScrollView>
        </KeyboardAvoidingView>
    );
}
