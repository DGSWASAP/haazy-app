import { ActivityIndicator, Pressable, StyleSheet, Text } from "react-native";
import { SEMANTIC } from "../constants/color";

/**
 * 메인 CTA 버튼. 로딩 상태와 비활성 상태를 지원합니다.
 *
 * @param {Object} props
 * @param {string} props.title - 버튼에 표시할 텍스트
 * @param {() => void} props.onPress - 버튼 클릭 시 실행할 함수
 * @param {boolean} [props.loading=false] - 로딩 상태 표시 여부
 * @param {boolean} [props.disabled=false] - 비활성 상태 여부
 */
export function PrimaryButton({ title, onPress, loading = false, disabled = false }) {
    const isInactive = loading || disabled;

    return (
        <Pressable
            accessibilityRole="button"
            accessibilityLabel={title}
            onPress={isInactive ? undefined : onPress}
            disabled={isInactive}
            style={({ pressed }) => [
                styles.button,
                isInactive && styles.disabled,
                pressed && !isInactive && styles.pressed,
            ]}
        >
            {loading ? (
                <ActivityIndicator color={SEMANTIC.textInverse} />
            ) : (
                <Text style={styles.title}>{title}</Text>
            )}
        </Pressable>
    );
}

const styles = StyleSheet.create({
    button: {
        backgroundColor: SEMANTIC.primary,
        paddingVertical: 14,
        borderRadius: 8,
        alignItems: "center",
        justifyContent: "center",
    },
    pressed: {
        opacity: 0.85,
    },
    disabled: {
        color: SEMANTIC.textDisabled,
        backgroundColor: SEMANTIC.disabled,
    },
    title: {
        color: SEMANTIC.textInverse,
        fontSize: 16,
        fontWeight: "600",
    },
});
