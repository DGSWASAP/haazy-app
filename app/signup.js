import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useColorScheme } from '../src/util/hooks/useColorScheme';
import { Colors } from '../src/util/theme/theme';
import { FormField } from '../src/Components/FormField';
import { PrimaryButton } from '../src/Components/PrimaryButton';
import { ErrorText } from '../src/Components/ErrorText';

// 환경 변수가 null이라면 아런 값도 넣지 않기
const SIGNUP_URL = (process.env.EXPO_PUBLIC_API_BASE_URL ?? '') + '/user/signup';

const PASSWORD_MIN_LENGTH = 8;

export default function Signup() {
    const router = useRouter();
    const scheme = useColorScheme() ?? 'light';
    const palette = Colors[scheme];

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [passwordConfirm, setPasswordConfirm] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState(null);

    const emailError = email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? '올바른 이메일 형식이 아닙니다' : null;
    const passwordError = password && password.length < PASSWORD_MIN_LENGTH ? `비밀번호는 ${PASSWORD_MIN_LENGTH}자 이상` : null;
    const confirmError = passwordConfirm && password !== passwordConfirm ? '비밀번호가 일치하지 않습니다' : null;

    const isValid = email && password && passwordConfirm && !emailError && !passwordError && !confirmError;

    const handleSubmit = async () => {
        setError(null);
        setSubmitting(true);
        try {
            // TODO: 백엔드 API 명세 확정 후 body 필드 확정
            const response = await fetch(SIGNUP_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, password }),
            });
            if (!response.ok) {
                throw new Error(`HTTP ${response.status}`);
            }
            // 성공 시 로그인 화면으로 리다이렉트 (이후 이슈에서 토큰 저장 추가)
            router.replace('/login');
        } catch (e) {
            setError(e.message);
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <KeyboardAvoidingView
            style={[styles.container, { backgroundColor: palette.background }]}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
            <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
                <Text style={[styles.title, { color: palette.text }]}>회원가입</Text>

                <FormField
                    label="이메일"
                    value={email}
                    onChangeText={setEmail}
                    placeholder="you@example.com"
                    keyboardType="email-address"
                    error={emailError}
                />
                <FormField
                    label="비밀번호"
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry
                    placeholder="8자 이상"
                    error={passwordError}
                />
                <FormField
                    label="비밀번호 확인"
                    value={passwordConfirm}
                    onChangeText={setPasswordConfirm}
                    secureTextEntry
                    placeholder="다시 입력"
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
                    <Text style={[styles.footerText, { color: palette.text }]}>
                        이미 계정이 있나요?{' '}
                        <Text
                            style={styles.link}
                            onPress={() => router.replace('/login')}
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
        fontWeight: 'bold',
        marginBottom: 32,
    },
    footer: {
        marginTop: 24,
        alignItems: 'center',
    },
    footerText: {
        fontSize: 14,
    },
    link: {
        color: '#0a7ea4',
        fontWeight: '600',
    },
});
