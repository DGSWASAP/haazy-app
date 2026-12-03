import { Ionicons } from "@expo/vector-icons";
import { requireOptionalNativeModule } from "expo-modules-core";
import { useFocusEffect } from "expo-router";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, TextInput } from "react-native";
import { Colors } from "../constants/theme/color";
import { PostFormField, postForm } from "./PostForm";

export default function PostLocationField({
  value,
  onChange,
  locating,
  setLocating,
  disabled,
  optional,
  palette = Colors.light,
}) {
  const pending = useRef(null);
  const isDisabled = useRef(disabled);
  const [error, setError] = useState("");

  useFocusEffect(
    useCallback(() => {
      setLocating(false);
      return () => {
        pending.current = null;
      };
    }, [setLocating])
  );
  useLayoutEffect(() => {
    isDisabled.current = disabled;
  }, [disabled]);

  async function selectCurrentLocation() {
    if (disabled || pending.current) return;
    const request = {};
    pending.current = request;
    setLocating(true);
    setError("");
    try {
      if (Platform.OS !== "web" && !requireOptionalNativeModule("ExpoLocation"))
        throw new Error("ExpoLocation is unavailable");
      const Location = require("expo-location");
      const permission = await Location.requestForegroundPermissionsAsync();
      if (pending.current !== request) return;
      if (!permission.granted) {
        setError("위치 권한을 허용하거나 장소를 직접 입력해주세요.");
        return;
      }
      const { coords } = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      if (pending.current !== request) return;
      const [address] =
        Platform.OS === "web" ? [] : await Location.reverseGeocodeAsync(coords).catch(() => []);
      if (pending.current !== request || isDisabled.current) return;
      const parts = [
        address?.region,
        address?.city,
        address?.district,
        address?.street,
        address?.streetNumber,
      ];
      const label = [...new Set(parts.filter(Boolean))]
        .join(" ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 255);
      onChange(label || `위도 ${coords.latitude.toFixed(3)}, 경도 ${coords.longitude.toFixed(3)}`);
    } catch {
      if (pending.current === request)
        setError("현재 위치를 확인하지 못했어요. 장소를 직접 입력해주세요.");
    } finally {
      if (pending.current === request) {
        pending.current = null;
        setLocating(false);
      }
    }
  }

  return (
    <PostFormField label={optional ? "장소 (선택)" : "장소"} palette={palette}>
      <TextInput
        accessibilityLabel="장소"
        value={value}
        onChangeText={text => {
          pending.current = null;
          setLocating(false);
          setError("");
          onChange(text);
        }}
        editable={!disabled}
        maxLength={255}
        placeholder="예시 · 본관 1층"
        placeholderTextColor={palette.textSecondary}
        style={[
          postForm.input,
          { color: palette.textPrimary, backgroundColor: palette.surfaceElevated },
        ]}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="현재 위치 선택"
        accessibilityHint="게시글에 표시할 장소에 현재 위치를 입력합니다."
        accessibilityState={{ busy: locating, disabled: Boolean(disabled || locating) }}
        disabled={disabled || locating}
        onPress={selectCurrentLocation}
        style={styles.locate}
      >
        <Ionicons
          name="location-outline"
          size={20}
          color={palette.textPrimary}
          accessible={false}
        />
        <Text style={{ color: palette.textPrimary }}>
          {locating ? "현재 위치 확인 중…" : "현재 위치 선택"}
        </Text>
      </Pressable>
      {error ? (
        <Text accessibilityRole="alert" style={{ color: palette.textPrimary }}>
          {error}
        </Text>
      ) : null}
    </PostFormField>
  );
}

const styles = StyleSheet.create({
  locate: {
    minHeight: 44,
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    marginTop: 4,
  },
});
