import { StyleSheet, Text, TextInput, View } from 'react-native';
import { useColorScheme } from '../util/hooks/useColorScheme';
import { Colors } from '../util/theme/theme';

/**
 * 라벨 + 텍스트 입력 + 인라인 에러 메시지를 한 줄로 묶은 필드.
 *
 * @param {Object} props
 * @param {string} props.label
 * @param {string} props.value
 * @param {(text: string) => void} props.onChangeText
 * @param {string} [props.placeholder]
 * @param {boolean} [props.secureTextEntry]
 * @param {string} [props.error]            - 인라인 에러 텍스트
 * @param {'default' | 'email-address' | 'numeric'} [props.keyboardType]
 */
export function FormField({
    label,
    value,
    onChangeText,
    placeholder,
    secureTextEntry,
    error,
    keyboardType = 'default',
}) {
    const scheme = useColorScheme() ?? 'light';
    const textColor = Colors[scheme].text;

    return (
        <View style={styles.wrapper}>
            <Text style={[styles.label, { color: textColor }]}>{label}</Text>
            <TextInput
                style={[
                    styles.input,
                    { color: textColor, borderColor: error ? '#c00' : '#999' },
                ]}
                value={value}
                onChangeText={onChangeText}
                placeholder={placeholder}
                placeholderTextColor="#999"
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
        fontWeight: '600',
        marginBottom: 6,
    },
    input: {
        borderWidth: 1,
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: 10,
        fontSize: 16,
    },
    errorText: {
        color: '#c00',
        fontSize: 12,
        marginTop: 4,
    },
});
