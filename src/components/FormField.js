import { StyleSheet, Text, TextInput, View } from "react-native";
import { Colors, SEMANTIC } from "../constants/color";
import { useColorScheme } from "../hooks/useColorScheme";

/**
 * 라벨 + 텍스트 입력 + 인라인 에러 메시지를 한 줄로 묶은 폼 필드 컴포넌트.
 *
 * @param {Object} props
 * @param {string} props.label - 입력 필드 라벨
 * @param {string} props.value - 입력 값
 * @param {(text: string) => void} props.onChangeText - 입력 값 변경 핸들러
 * @param {string} [props.placeholder] - 플레이스홀더 텍스트
 * @param {boolean} [props.secureTextEntry] - 비밀번호 입력 여부
 * @param {string} [props.error] - 인라인 에러 텍스트
 * @param {'default' | 'email-address' | 'numeric'} [props.keyboardType='default'] - 키보드 타입
 */
export function FormField({
    label,
    value,
    onChangeText,
    placeholder,
    secureTextEntry,
    error,
    keyboardType = "default",
}) {
    const scheme = useColorScheme() ?? "light";
    const palette = Colors[scheme];

    return (
        <View style={styles.wrapper}>
            <Text style={[styles.label, { color: palette.textPrimary }]}>{label}</Text>
            <TextInput
                style={[
                    styles.input,
                    {
                        color: palette.textPrimary,
                        borderColor: error ? SEMANTIC.error : palette.border,
                    },
                ]}
                accessibilityLabel={label}
                value={value}
                onChangeText={onChangeText}
                placeholder={placeholder}
                placeholderTextColor={palette.placeholder}
                secureTextEntry={secureTextEntry}
                keyboardType={keyboardType}
                autoCapitalize="none"
                autoCorrect={false}
            />
            {error ? <Text style={styles.errorText}>{error}</Text> : null}
        </View>
    );
}

const styles = StyleSheet.create({
    wrapper: {
        marginBottom: 16,
    },
    label: {
        fontSize: 14,
        fontWeight: "600",
        marginBottom: 6,
    },
    input: {
        height: 40,
        borderBottomWidth: 1.5,
        fontSize: 16,
        paddingVertical: 4,
    },
    errorText: {
        color: SEMANTIC.error,
        fontSize: 12,
        marginTop: 4,
    },
});
