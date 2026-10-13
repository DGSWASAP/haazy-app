import { useRef, useState } from "react";
import { Text, TextInput, View } from "react-native";
import { login, normalizeAccessToken } from "../services/auth";
import { Action, styles } from "./CommunityUI";

export default function AccessTokenPanel({ hasToken, onApply, disabled }) {
    const [value, setValue] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [expanded, setExpanded] = useState(!hasToken);
    const [error, setError] = useState("");
    const [loggingIn, setLoggingIn] = useState(false);
    const pendingLogin = useRef(false);
    const blocked = disabled || loggingIn;
    const inputStyle = [styles.searchInput, { marginHorizontal: 0, marginTop: 8 }];

    async function apply(token) {
        await onApply(token);
        setValue("");
        setPassword("");
        setError("");
        setExpanded(false);
    }

    async function signIn() {
        if (pendingLogin.current || disabled) return;
        pendingLogin.current = true;
        setLoggingIn(true);
        setError("");
        try {
            await apply(await login(email, password));
        } catch (e) {
            setError(e.message || "로그인에 실패했습니다. 다시 시도해주세요.");
        } finally {
            pendingLogin.current = false;
            setLoggingIn(false);
        }
    }

    return (
        <View style={{ paddingHorizontal: 22 }}>
            <Action
                label="서버 인증 설정"
                onPress={() => setExpanded(!expanded)}
                disabled={blocked}
            >
                <Text style={styles.link}>
                    {hasToken ? "서버 인증 설정 · 다시 로그인" : "서버 로그인"}
                </Text>
            </Action>
            {expanded && (
                <>
                    <Text style={styles.meta}>
                        테스트 계정으로 로그인하면 토큰이 자동으로 적용됩니다.
                    </Text>
                    <TextInput
                        accessibilityLabel="이메일"
                        autoCapitalize="none"
                        autoCorrect={false}
                        keyboardType="email-address"
                        editable={!blocked}
                        value={email}
                        onChangeText={setEmail}
                        placeholder="이메일"
                        style={inputStyle}
                    />
                    <TextInput
                        accessibilityLabel="비밀번호"
                        secureTextEntry
                        autoCapitalize="none"
                        autoCorrect={false}
                        editable={!blocked}
                        value={password}
                        onChangeText={setPassword}
                        placeholder="비밀번호"
                        style={inputStyle}
                    />
                    <Action
                        label="로그인"
                        disabled={blocked || !email.trim() || !password}
                        onPress={signIn}
                    >
                        <Text style={styles.link}>{loggingIn ? "로그인 중…" : "로그인"}</Text>
                    </Action>
                    <Text style={styles.meta}>
                        이미 발급받은 accessToken을 직접 적용할 수도 있습니다.
                    </Text>
                    <TextInput
                        accessibilityLabel="accessToken"
                        secureTextEntry
                        autoCapitalize="none"
                        autoCorrect={false}
                        editable={!blocked}
                        value={value}
                        onChangeText={setValue}
                        placeholder="accessToken 또는 로그인 응답 붙여넣기"
                        style={inputStyle}
                    />
                    <Action
                        label="토큰 적용"
                        disabled={blocked || !value.trim()}
                        onPress={async () => {
                            try {
                                await apply(normalizeAccessToken(value));
                            } catch (e) {
                                setError(e.message || "토큰을 적용하지 못했습니다.");
                            }
                        }}
                    >
                        <Text style={styles.link}>토큰 적용</Text>
                    </Action>
                    {error ? (
                        <Text accessibilityRole="alert" style={{ color: "#B43C3C" }}>
                            {error}
                        </Text>
                    ) : null}
                </>
            )}
        </View>
    );
}
