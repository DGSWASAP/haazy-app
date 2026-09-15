import { useState } from 'react';
import { Platform, Text, TextInput, View } from 'react-native';
import { Action, styles } from './CommunityUI';

export default function AccessTokenPanel({ hasToken, onApply, disabled }) {
    const [value, setValue] = useState('');
    const [expanded, setExpanded] = useState(!hasToken);
    const [error, setError] = useState('');
    return (
        <View style={{ paddingHorizontal: 22 }}>
            <Action
                label="서버 인증 설정"
                onPress={() => setExpanded(!expanded)}
                disabled={disabled}
            >
                <Text style={styles.link}>
                    {hasToken ? '서버 연결 · 토큰 변경' : 'accessToken 설정'}
                </Text>
            </Action>
            {expanded && (
                <>
                    <Text style={styles.meta}>
                        {Platform.OS === 'web'
                            ? 'Console의 localStorage 또는 아래 입력으로 설정하세요.'
                            : '발급받은 토큰을 입력하세요. 앱을 종료하면 다시 입력해야 합니다.'}
                    </Text>
                    <TextInput
                        accessibilityLabel="accessToken"
                        secureTextEntry
                        autoCapitalize="none"
                        autoCorrect={false}
                        value={value}
                        onChangeText={setValue}
                        placeholder="accessToken 붙여넣기"
                        style={[
                            styles.searchInput,
                            { marginHorizontal: 0, marginTop: 8 },
                        ]}
                    />
                    {error ? (
                        <Text accessibilityRole="alert">{error}</Text>
                    ) : null}
                    <Action
                        label="토큰 적용"
                        disabled={disabled || !value.trim()}
                        onPress={() => {
                            try {
                                onApply(
                                    value.trim().replace(/^Bearer\s+/i, ''),
                                );
                                setValue('');
                                setError('');
                                setExpanded(false);
                            } catch {
                                setError(
                                    '토큰을 저장하지 못했습니다. 브라우저 저장소 설정을 확인해주세요.',
                                );
                            }
                        }}
                    >
                        <Text style={styles.link}>토큰 적용</Text>
                    </Action>
                </>
            )}
        </View>
    );
}
