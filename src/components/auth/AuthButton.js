import { ActivityIndicator, Pressable, StyleSheet, Text } from "react-native";
import { LAYOUT } from "../../constants/layout/layout";
import { SEMANTIC } from "../../constants/theme/color";
import { FONT_SIZE } from "../../constants/theme/typography";

/**
 * 메인 CTA 버튼. 로딩 상태와 비활성 상태를 지원합니다.
 *
 * @param {Object} props
 * @param {import("react").ReactNode} [props.icon] - 버튼 텍스트 앞의 아이콘
 * @param {string} props.title - 버튼에 표시할 텍스트
 * @param {() => void} props.onPress - 버튼 클릭 시 실행할 함수
 * @param {boolean} [props.loading=false] - 로딩 상태 표시 여부
 * @param {boolean} [props.disabled=false] - 비활성 상태 여부
 * @param {import("react-native").StyleProp<import("react-native").ViewStyle>} [props.style] - 추가 버튼 스타일
 * @param {import("react-native").StyleProp<import("react-native").TextStyle>} [props.textStyle] - 추가 텍스트 스타일
 */
export function AuthButton({
  title,
  icon,
  onPress,
  loading = false,
  disabled = false,
  style,
  textStyle,
}) {
  const isInactive = loading || disabled;

  return (
    <Pressable
      onPress={isInactive ? undefined : onPress}
      disabled={isInactive}
      accessibilityRole="button"
      accessibilityState={{ disabled: isInactive, busy: loading }}
      style={({ pressed }) => [
        styles.button,
        isInactive && styles.disabled,
        pressed && !isInactive && styles.pressed,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator
          color={StyleSheet.flatten(textStyle)?.color || SEMANTIC.textInverse}
          size="small"
        />
      ) : (
        <>
          {icon}
          <Text style={[styles.title, isInactive && styles.disabledTitle, textStyle]}>{title}</Text>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: "100%",
    maxWidth: 400,
    height: LAYOUT.buttonHeight,
    backgroundColor: SEMANTIC.secondary,
    borderRadius: 50,
    flexDirection: "row",
    gap: 12,
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
    shadowColor: "#000000",
    shadowOpacity: 0.2,
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowRadius: 6,
    elevation: 4,
  },
  pressed: {
    opacity: 0.85,
  },
  disabled: {
    backgroundColor: SEMANTIC.disabled,
    shadowOpacity: 0,
    elevation: 0,
  },
  title: {
    color: SEMANTIC.textInverse,
    fontSize: FONT_SIZE.md,
    fontWeight: "700",
    letterSpacing: 0.3,
  },
  disabledTitle: {
    color: SEMANTIC.textDisabled,
  },
});
