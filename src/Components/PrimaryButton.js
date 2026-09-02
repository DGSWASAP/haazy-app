import { Pressable, StyleSheet, Text, ActivityIndicator } from 'react-native';

/**
 * 메인 CTA 버튼. 로딩 상태와 비활성 상태 지원.
 *
 * @param {Object} props
 * @param {string} props.title
 * @param {() => void} props.onPress
 * @param {boolean} [props.loading]
 * @param {boolean} [props.disabled]
 */
export function PrimaryButton({ title, onPress, loading = false, disabled = false }) {
    const isInactive = loading || disabled;

    return (
        <Pressable
            onPress={isInactive ? undefined : onPress}
            disabled={isInactive}
            style={({ pressed }) => [
                styles.button,
                isInactive && styles.disabled,
                pressed && !isInactive && styles.pressed,
            ]}
        >
            {loading ? (
                <ActivityIndicator color="#fff" />
            ) : (
                <Text style={styles.title}>{title}</Text>
            )}
        </Pressable>
    );
}

const styles = StyleSheet.create({
    button: {
        backgroundColor: '#0a7ea4',
        paddingVertical: 14,
        borderRadius: 8,
        alignItems: 'center',
        justifyContent: 'center',
    },
    pressed: {
        opacity: 0.85,
    },
    disabled: {
        backgroundColor: '#9bb6c0',
    },
    title: {
        color: '#fff',
        fontSize: 16,
        fontWeight: '600',
    },
});
