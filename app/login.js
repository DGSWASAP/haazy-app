import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useColorScheme } from '../src/util/hooks/useColorScheme';
import { Colors } from '../src/util/theme/theme';
import { FormField } from '../src/Components/FormField';
import { PrimaryButton } from '../src/Components/PrimaryButton';
import { ErrorText } from '../src/Components/ErrorText';

const LOGIN_URL = (process.env.EXPO_PUBLIC_API_BASE_URL ?? '') + '/user/login';

export default function Login() {
    const router = useRouter();
    const scheme = useColorScheme() ?? 'light';
    const palette = Colors[scheme];

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState(null);

    const handleSubmit = async () => {
        setError(null);
        setSubmitting(true);
        try {
            // TODO: 백엔드 API 명세 확정 후 실제 fetch 구현
            // 현재는 골격만. 명세 확인 후 LOGIN_URL, body, 응답 처리 추가.
            const response = await fetch(LOGIN_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, password }),
            });
            if (!response.ok) {
                throw new Error(`HTTP ${response.status}`);
            }
            // 성공 시 토큰 저장 + 홈으로 이동 (이후 이슈에서 SecureStore/리다이렉트 추가)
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
                <Text style={[styles.title, { color: palette.text }]}>로그인</Text>

                <FormField
                    label="이메일"
                    value={email}
                    onChangeText={setEmail}
                    placeholder="you@example.com"
                    keyboardType="email-address"
                />
                <FormField
                    label="비밀번호"
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry
                    placeholder="••••••••"
                />

                <ErrorText message={error} />

                <PrimaryButton title="로그인" onPress={handleSubmit} loading={submitting} />

                <View style={styles.footer}>
                    <Text style={[styles.footerText, { color: palette.text }]}>
                        계정이 없나요?{' '}
                        <Text
                            style={styles.link}
                            onPress={() => router.push('/signup')}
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
