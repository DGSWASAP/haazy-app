import Ionicons from "@expo/vector-icons/Ionicons";
import { useState } from "react";
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { LAYOUT } from "../../constants/layout/layout";
import { Colors } from "../../constants/theme/color";
import { FONT_SIZE } from "../../constants/theme/typography";
import { useColorScheme } from "../../hooks/useColorScheme";

/**
 * 라벨 + 텍스트 입력 + 인라인 에러 메시지를 한 줄로 묶은 폼 필드 컴포넌트.
 *
 * @param {Object} props
 * @param {string} [props.label] - 입력 필드 라벨 (선택)
 * @param {string} props.value - 입력 값
 * @param {(text: string) => void} props.onChangeText - 입력 값 변경 핸들러
 * @param {string} [props.placeholder] - 플레이스홀더 텍스트
 * @param {boolean} [props.secureTextEntry] - 비밀번호 입력 여부
 * @param {string | null} [props.error] - 인라인 에러 텍스트
 * @param {'default' | 'email-address' | 'numeric' | 'phone-pad' | 'number-pad'} [props.keyboardType='default'] - 키보드 타입
 * @param {import("react-native").StyleProp<import("react-native").ViewStyle>} [props.containerStyle] - 컨테이너 스타일
 * @param {import("react-native").StyleProp<import("react-native").TextStyle>} [props.inputStyle] - 입력창 스타일
 * @param {React.ReactNode} [props.rightElement] - 입력 필드 우측에 표시할 요소 (인증 버튼 등)
 * @param {boolean} [props.visible=false] - 입력폼 내용 노출 여부 (props.SecureTextEntry가 true시에)
 * @param {boolean} [props.editable=true] - 입력 가능 여부
 * @param {typeof Colors.light} [props.palette] - 화면의 색상 토큰. 생략하면 시스템 테마를 따릅니다.
 */
export function FormField({
  label,
  value,
  onChangeText,
  placeholder,
  secureTextEntry,
  error,
  keyboardType = "default",
  containerStyle,
  inputStyle,
  rightElement,
  editable = true,
  palette: paletteOverride,
  ...restProps
}) {
  const scheme = useColorScheme() ?? "light";
  const palette = paletteOverride ?? Colors[scheme];
  const [visible, setVisible] = useState(false);

  return (
    <View style={[styles.wrapper, containerStyle]}>
      {label ? <Text style={[styles.label, { color: palette.textPrimary }]}>{label}</Text> : null}
      <View
        style={[
          styles.inputContainer,
          {
            borderBottomColor: error ? palette.error : palette.border,
          },
        ]}
      >
        <TextInput
          style={[
            styles.input,
            {
              color: editable ? palette.textPrimary : palette.textDisabled,
            },
            inputStyle,
          ]}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={palette.placeholder}
          secureTextEntry={Boolean(secureTextEntry) && !visible}
          keyboardType={keyboardType}
          autoCapitalize="none"
          autoCorrect={false}
          editable={editable}
          {...restProps}
        />
        {rightElement ? <View style={styles.rightElement}>{rightElement}</View> : null}
        {secureTextEntry ? (
          <TouchableOpacity
            style={styles.rightElement}
            accessibilityRole="button"
            accessibilityLabel={visible ? "비밀번호 숨기기" : "비밀번호 표시"}
            onPress={() => setVisible(current => !current)}
          >
            <Ionicons
              name={visible ? "eye" : "eye-off-outline"}
              size={24}
              color={palette.textPrimary}
            />
          </TouchableOpacity>
        ) : null}
      </View>
      {error ? <Text style={[styles.errorText, { color: palette.error }]}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    width: "100%",
    maxWidth: 400,
    marginBottom: LAYOUT.spacing.md,
  },
  label: {
    fontSize: FONT_SIZE.sm,
    fontWeight: "600",
    marginBottom: 6,
    paddingHorizontal: 6,
  },
  inputContainer: {
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: 1.5,
  },
  input: {
    flex: 1,
    height: LAYOUT.inputHeight ?? 44,
    fontSize: FONT_SIZE.md,
    paddingVertical: 8,
    paddingHorizontal: 2,
  },
  rightElement: {
    paddingLeft: 8,
    justifyContent: "center",
  },
  errorText: {
    fontSize: FONT_SIZE.xs,
    marginTop: 4,
  },
});
