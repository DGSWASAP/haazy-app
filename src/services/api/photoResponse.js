import { fromByteArray } from "base64-js";
import { Platform } from "react-native";

// Expo fetch otherwise copies native response bytes into React Native's Blob store.
export const photoResponseType = Platform.OS === "web" ? "blob" : "bytes";

export function photoDataUri({ bytes, type, size }) {
  if (!size || !["image/jpeg", "image/png"].includes(type))
    throw new Error("사진 응답을 확인하지 못했습니다.");
  return `data:${type};base64,${fromByteArray(bytes)}`;
}
