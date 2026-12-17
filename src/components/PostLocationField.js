import Ionicons from "@expo/vector-icons/Ionicons";
import { requireOptionalNativeModule } from "expo-modules-core";
import { useFocusEffect } from "expo-router";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { AppState, Platform, Pressable, StyleSheet, Text, TextInput } from "react-native";
import { Colors } from "../constants/theme/color";
import { formatKoreanAddress } from "../services/koreanAddress";
import { PostFormField, postForm } from "./PostForm";

const PERMISSION_TIMEOUT_MS = 30000;
const POSITION_TIMEOUT_MS = 15000;
const ADDRESS_TIMEOUT_MS = 8000;
const PERMISSION_ERROR = "위치 권한을 허용하거나 장소를 직접 입력해주세요.";
const ADDRESS_ERROR = "한국어 주소를 확인하지 못했어요. 장소를 직접 입력해주세요.";
const LEGACY_COORDINATE_LABEL = /^위도 -?\d+\.\d{3}(?:\d{2})?, 경도 -?\d+\.\d{3}(?:\d{2})?$/;

async function withTimeout(operation, timeoutMs) {
  let timer;
  try {
    return await Promise.race([
      operation,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("Location request timed out")), timeoutMs);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

async function getKoreanAddress(Location, { latitude, longitude }, isCurrent) {
  try {
    const postAddress = requireOptionalNativeModule("PostAddress");
    const address = await postAddress?.reverseGeocodeAsync(latitude, longitude);
    const label = formatKoreanAddress(address);
    if (label) return label;
  } catch {
    // The localized geocoder can fail even when the device geocoder has a usable result.
  }
  if (!isCurrent()) return "";
  const candidates = await Location.reverseGeocodeAsync({ latitude, longitude });
  for (const address of candidates) {
    const label = formatKoreanAddress(address);
    if (label) return label;
  }
  return "";
}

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
      const subscription = AppState.addEventListener("change", state => {
        // Android can also report background during the system location dialogs.
        if (state === "background" && pending.current?.geocoding) {
          pending.current = null;
          setLocating(false);
        }
      });
      return () => {
        subscription.remove();
        pending.current = null;
      };
    }, [setLocating])
  );
  useLayoutEffect(() => {
    isDisabled.current = disabled;
  }, [disabled]);

  async function selectCurrentLocation() {
    if (disabled || pending.current || AppState.currentState === "background") return;
    const request = {};
    pending.current = request;
    const isCurrent = () =>
      pending.current === request && !isDisabled.current && AppState.currentState !== "background";
    setLocating(true);
    setError("");
    try {
      if (!requireOptionalNativeModule("ExpoLocation"))
        throw new Error("ExpoLocation is unavailable");
      const Location = require("expo-location");
      const servicesEnabled = await withTimeout(
        Location.hasServicesEnabledAsync(),
        POSITION_TIMEOUT_MS
      );
      if (!isCurrent()) return;
      if (!servicesEnabled) {
        setError("기기의 위치 서비스를 켜거나 장소를 직접 입력해주세요.");
        return;
      }
      const permission = await withTimeout(
        Location.requestForegroundPermissionsAsync(),
        PERMISSION_TIMEOUT_MS
      );
      if (!isCurrent()) return;
      if (!permission.granted) {
        setError(
          permission.canAskAgain === false
            ? "기기 설정에서 위치 권한을 허용하거나 장소를 직접 입력해주세요."
            : PERMISSION_ERROR
        );
        return;
      }

      const { coords } = await withTimeout(
        Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
        POSITION_TIMEOUT_MS
      );
      if (!isCurrent()) return;
      const { latitude, longitude } = coords;
      if (
        !Number.isFinite(latitude) ||
        Math.abs(latitude) > 90 ||
        !Number.isFinite(longitude) ||
        Math.abs(longitude) > 180
      )
        throw new Error("Invalid location coordinates");

      request.geocoding = true;
      const label = await withTimeout(
        getKoreanAddress(Location, coords, isCurrent),
        ADDRESS_TIMEOUT_MS
      ).catch(() => "");
      if (!isCurrent()) return;
      if (label) onChange(label);
      else {
        if (LEGACY_COORDINATE_LABEL.test(value)) onChange("");
        setError(ADDRESS_ERROR);
      }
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
      {Platform.OS !== "web" ? (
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
      ) : (
        <Text style={{ color: palette.textSecondary }}>웹에서는 장소를 직접 입력해주세요.</Text>
      )}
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
