import { fromByteArray } from "base64-js";
import { Platform } from "react-native";

// Expo fetch otherwise copies native response bytes into React Native's Blob store.
export const photoResponseType = Platform.OS === "web" ? "blob" : "bytes";

// A shared native response can feed several cards. Keep no strong reference to its bytes.
const dataUris = new WeakMap();

export function photoDataUri(photo) {
  const { bytes, type, size } = photo;
  if (!size || !["image/jpeg", "image/png"].includes(type))
    throw new Error("사진 응답을 확인하지 못했습니다.");
  const existing = dataUris.get(photo);
  if (existing) return existing;
  const uri = `data:${type};base64,${fromByteArray(bytes)}`;
  dataUris.set(photo, uri);
  return uri;
}
