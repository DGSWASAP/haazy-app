import { Pressable, Text } from "react-native";
import { PostFormField } from "./PostForm";
import { Colors } from "../constants/theme/color";

export default function DateTimeField({ label, mode, value, onChange, palette, disabled }) {
  const date = mode === "date";
  return (
    <PostFormField label={label} palette={palette}>
      <input
        aria-label={date ? "날짜" : "시간"}
        type={mode}
        required={date}
        value={date ? value : value.slice(0, 5)}
        onChange={event => onChange(event.target.value)}
        disabled={disabled}
        style={{
          minHeight: 62,
          boxSizing: "border-box",
          width: "100%",
          border: 0,
          borderRadius: 24,
          padding: "0 24px",
          fontSize: 18,
          color: palette.textPrimary,
          backgroundColor: palette.surfaceElevated,
          colorScheme: palette === Colors.dark ? "dark" : "light",
          boxShadow: "0 3px 6px rgba(0, 0, 0, 0.14)",
        }}
      />
      {!date && value ? (
        <Pressable accessibilityRole="button" onPress={() => onChange("")} disabled={disabled}>
          <Text style={{ color: palette.textSecondary, padding: 12 }}>시간 지우기</Text>
        </Pressable>
      ) : null}
    </PostFormField>
  );
}
