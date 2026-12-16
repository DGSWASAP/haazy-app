import Ionicons from "@expo/vector-icons/Ionicons";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { AppState, Platform, Pressable, StyleSheet, TextInput } from "react-native";

// Keep visibility local to this field. Never copy the password into another state.
export default function PasswordInput({
  accessibilityLabel = "비밀번호",
  editable = true,
  iconColor = "#475569",
  ...props
}) {
  const [revealed, setRevealed] = useState(false);
  const visible = editable && revealed;
  useFocusEffect(
    useCallback(() => {
      if (!visible) return;
      const hide = () => setRevealed(false);
      const change = AppState.addEventListener("change", state => {
        if (state !== "active") hide();
      });
      // Android may show the notification drawer without changing AppState.
      const blur = Platform.OS === "android" ? AppState.addEventListener("blur", hide) : null;
      return () => {
        change?.remove();
        blur?.remove();
        hide();
      };
    }, [visible])
  );

  return (
    <>
      <TextInput
        {...props}
        accessibilityLabel={accessibilityLabel}
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        editable={editable}
        secureTextEntry={!visible}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel + (visible ? " 숨기기" : " 표시")}
        accessibilityState={{ disabled: !editable }}
        disabled={!editable}
        onPress={() => setRevealed(current => !current)}
        style={styles.toggle}
      >
        <Ionicons name={visible ? "eye" : "eye-off-outline"} size={22} color={iconColor} />
      </Pressable>
    </>
  );
}

const styles = StyleSheet.create({
  toggle: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
});
