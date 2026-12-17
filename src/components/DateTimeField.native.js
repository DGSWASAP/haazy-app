import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import {
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TurboModuleRegistry,
  UIManager,
  View,
} from "react-native";
import { PostFormField, postForm } from "./PostForm";

// The picker loads all four Android modules when it is imported.
const hasNativePicker =
  Platform.OS === "android"
    ? ["RNCDatePicker", "RNCTimePicker", "RNCMaterialDatePicker", "RNCMaterialTimePicker"].every(
        name => TurboModuleRegistry.get(name) != null
      )
    : UIManager.hasViewManagerConfig("RNDateTimePicker");
const { default: DateTimePicker, DateTimePickerAndroid } = hasNativePicker
  ? require("@react-native-community/datetimepicker")
  : {};

const pad = number => String(number).padStart(2, "0");

function formatSelection(date, mode) {
  if (mode === "time") return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  const year = String(date.getFullYear()).padStart(4, "0");
  return `${year}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export default function DateTimeField({ label, mode, value, onChange, palette, disabled }) {
  const [selection, setSelection] = useState(null);
  const date = mode === "date";
  const caption = date ? "날짜" : "시간";
  useFocusEffect(
    useCallback(
      () => () => {
        if (Platform.OS === "android") DateTimePickerAndroid?.dismiss(mode);
        else setSelection(null);
      },
      [mode]
    )
  );

  function open() {
    const now = new Date();
    const current = !value
      ? now
      : date
        ? new Date(`${value}T12:00:00`)
        : new Date(`${formatSelection(now, "date")}T${value.slice(0, 5)}:00`);
    const initial = Number.isNaN(current.getTime()) ? now : current;
    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({
        value: initial,
        mode,
        is24Hour: !date,
        onValueChange: (_, next) => onChange(formatSelection(next, mode)),
      });
    } else setSelection(initial);
  }

  return (
    <PostFormField label={label} palette={palette}>
      {hasNativePicker ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${caption} 선택`}
          accessibilityValue={value ? { text: date ? value : value.slice(0, 5) } : undefined}
          disabled={disabled}
          onPress={open}
          style={[postForm.input, { backgroundColor: palette.surfaceElevated }]}
        >
          <Text
            style={{ color: value ? palette.textPrimary : palette.textSecondary, fontSize: 18 }}
          >
            {value ? (date ? value : value.slice(0, 5)) : `${caption} 선택`}
          </Text>
        </Pressable>
      ) : (
        <TextInput
          accessibilityLabel={caption}
          autoCorrect={false}
          editable={!disabled}
          maxLength={date ? 10 : 5}
          onChangeText={onChange}
          placeholder={date ? "YYYY-MM-DD" : "HH:mm"}
          placeholderTextColor={palette.textSecondary}
          style={[
            postForm.input,
            { backgroundColor: palette.surfaceElevated, color: palette.textPrimary },
          ]}
          value={date ? value : value.slice(0, 5)}
        />
      )}
      {!date && value ? (
        <Pressable accessibilityRole="button" onPress={() => onChange("")} disabled={disabled}>
          <Text style={{ color: palette.textSecondary, padding: 12 }}>시간 지우기</Text>
        </Pressable>
      ) : null}
      {selection ? (
        <Modal transparent animationType="fade" onRequestClose={() => setSelection(null)}>
          <View style={styles.backdrop}>
            <View
              accessibilityViewIsModal
              style={[styles.dialog, { backgroundColor: palette.surfaceElevated }]}
            >
              <DateTimePicker
                mode={mode}
                display="spinner"
                themeVariant="light"
                value={selection}
                onValueChange={(_, next) => setSelection(next)}
              />
              <View style={styles.actions}>
                <Pressable accessibilityRole="button" onPress={() => setSelection(null)}>
                  <Text style={[styles.action, { color: palette.textSecondary }]}>취소</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    onChange(formatSelection(selection, mode));
                    setSelection(null);
                  }}
                >
                  <Text style={[styles.action, { color: palette.textPrimary }]}>확인</Text>
                </Pressable>
              </View>
            </View>
          </View>
        </Modal>
      ) : null}
    </PostFormField>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: "center", padding: 20, backgroundColor: "rgba(0,0,0,0.35)" },
  dialog: { width: "100%", maxWidth: 360, alignSelf: "center", padding: 16, borderRadius: 24 },
  actions: { flexDirection: "row", justifyContent: "flex-end", gap: 8 },
  action: { minHeight: 44, paddingHorizontal: 16, paddingVertical: 11, fontSize: 16 },
});
