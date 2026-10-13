import { StyleSheet, Text } from "react-native";
import { SEMANTIC } from "../constants/color";

/**
 * 에러 메시지를 표시하는 컴포넌트.
 * 메시지가 없으면 렌더링하지 않음.
 *
 * @param {Object} props
 * @param {string | null} props.message - 표시할 에러 메시지
 */
export function ErrorText({ message }) {
    if (!message) return null;
    return <Text style={styles.text}>{message}</Text>;
}

const styles = StyleSheet.create({
    text: {
        color: SEMANTIC.error,
        fontSize: 14,
        marginBottom: 12,
        textAlign: "center",
    },
});
