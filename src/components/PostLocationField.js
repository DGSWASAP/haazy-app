import { Ionicons } from "@expo/vector-icons";
import { requireOptionalNativeModule } from "expo-modules-core";
import { useFocusEffect } from "expo-router";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, TextInput } from "react-native";
import { Colors } from "../constants/theme/color";
import { PostFormField, postForm } from "./PostForm";

const POSITION_TIMEOUT_MS = 15000;
const ADDRESS_TIMEOUT_MS = 3000;
const PERMISSION_ERROR = "위치 권한을 허용하거나 장소를 직접 입력해주세요.";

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

function getWebPosition() {
  const geolocation = globalThis.navigator?.geolocation;
  if (!geolocation) throw new Error("Browser geolocation is unavailable");
  return new Promise((resolve, reject) => {
    geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      maximumAge: 0,
      timeout: POSITION_TIMEOUT_MS,
    });
  });
}

async function getKoreanAddress(Location, coords) {
  const postAddress = requireOptionalNativeModule("PostAddress");
  const address = postAddress
    ? await postAddress.reverseGeocodeAsync(coords.latitude, coords.longitude)
    : (await Location.reverseGeocodeAsync(coords))[0];
  const includesHangul = part => /[가-힣]/.test(part ?? "");
  const street = includesHangul(address?.street) ? address.street : null;
  const detail = street ?? address?.name;
  if (!includesHangul(detail)) return "";

  const areas = [address.region, address.city, address.subregion, address.district].filter(
    includesHangul
  );
  const parts = [...areas, detail, street ? address.streetNumber : null].filter(Boolean);
  return [...new Set(parts)].join(" ").replace(/\s+/g, " ").trim().slice(0, 255);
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
      let Location;
      if (Platform.OS !== "web") {
        if (!requireOptionalNativeModule("ExpoLocation"))
          throw new Error("ExpoLocation is unavailable");
        Location = require("expo-location");
        const servicesEnabled = await withTimeout(
          Location.hasServicesEnabledAsync(),
          POSITION_TIMEOUT_MS
        );
        if (pending.current !== request) return;
        if (!servicesEnabled) {
          setError("기기의 위치 서비스를 켜거나 장소를 직접 입력해주세요.");
          return;
        }
        const permission = await Location.requestForegroundPermissionsAsync();
        if (pending.current !== request) return;
        if (!permission.granted) {
          setError(PERMISSION_ERROR);
          return;
        }
      }

      const { coords } = await (Location
        ? withTimeout(
            Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
            POSITION_TIMEOUT_MS
          )
        : getWebPosition());
      if (pending.current !== request || isDisabled.current) return;
      const { latitude, longitude } = coords;
      if (
        !Number.isFinite(latitude) ||
        Math.abs(latitude) > 90 ||
        !Number.isFinite(longitude) ||
        Math.abs(longitude) > 180
      )
        throw new Error("Invalid location coordinates");

      const label = Location
        ? await withTimeout(getKoreanAddress(Location, coords), ADDRESS_TIMEOUT_MS).catch(() => "")
        : "";
      if (pending.current !== request || isDisabled.current) return;
      onChange(label || `위도 ${latitude.toFixed(5)}, 경도 ${longitude.toFixed(5)}`);
    } catch (error) {
      if (pending.current !== request) return;
      setError(
        Platform.OS === "web" && error?.code === 1
          ? PERMISSION_ERROR
          : "현재 위치를 확인하지 못했어요. 장소를 직접 입력해주세요."
      );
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
