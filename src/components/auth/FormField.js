import { StyleSheet, Text, TextInput, View } from "react-native";
import { Colors, SEMANTIC } from "../../constants/color";
import { LAYOUT } from "../../constants/layout";
import { FONT_SIZE } from "../../constants/typography";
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
 * @param {'default' | 'email-address' | 'numeric' | 'phone-pad'} [props.keyboardType='default'] - 키보드 타입
 * @param {import("react-native").StyleProp<import("react-native").ViewStyle>} [props.containerStyle] - 컨테이너 스타일
 * @param {import("react-native").StyleProp<import("react-native").TextStyle>} [props.inputStyle] - 입력창 스타일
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
  ...restProps
}) {
  const scheme = useColorScheme() ?? "light";
  const palette = Colors[scheme];

  return (
    <View style={[styles.wrapper, containerStyle]}>
      {label ? <Text style={[styles.label, { color: palette.textPrimary }]}>{label}</Text> : null}
      <TextInput
        style={[
          styles.input,
          {
            color: palette.textPrimary,
            borderBottomColor: error ? SEMANTIC.error : palette.border,
          },
          inputStyle,
        ]}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={palette.placeholder}
        secureTextEntry={secureTextEntry}
        keyboardType={keyboardType}
        autoCapitalize="none"
        autoCorrect={false}
        {...restProps}
      />
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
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
  input: {
    height: LAYOUT.inputHeight ?? 44,
    borderBottomWidth: 1.5,
    fontSize: FONT_SIZE.md,
    paddingVertical: 8,
    paddingHorizontal: 2,
  },
  errorText: {
    color: SEMANTIC.error,
    fontSize: FONT_SIZE.xs,
    marginTop: 4,
  },
});
