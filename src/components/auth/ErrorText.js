import { StyleSheet, Text } from "react-native";
import { LAYOUT } from "../../constants/layout/layout";
import { SEMANTIC } from "../../constants/theme/color";
import { FONT_SIZE } from "../../constants/theme/typography";

/**
 * 에러 메시지를 표시하는 컴포넌트.
 * 메시지가 없으면 렌더링하지 않음.
 *
 * @param {Object} props
 * @param {string | null} props.message - 표시할 에러 메시지
 * @param {import("react-native").StyleProp<import("react-native").TextStyle>} [props.style] - 추가 텍스트 스타일
 */
export function ErrorText({ message, style }) {
  if (!message) return null;
  return (
    <Text style={[styles.text, style]} accessibilityRole="alert" accessibilityLiveRegion="polite">
      {message}
    </Text>
  );
}

const styles = StyleSheet.create({
  text: {
    color: SEMANTIC.error,
    fontSize: FONT_SIZE.sm,
    marginBottom: LAYOUT.spacing.sm,
    textAlign: "center",
    fontWeight: "500",
  },
});
