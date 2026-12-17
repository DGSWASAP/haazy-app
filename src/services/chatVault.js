import * as SecureStore from "expo-secure-store";

const KEY = "haazy.chat.key.v1";
const DATA = "haazy.chat.data.v1";
const storage = () => require("@react-native-async-storage/async-storage").default;
const keyOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };

// Called only inside the session queue. Destroy both halves even if one store fails.
export async function eraseVault() {
  const results = await Promise.allSettled([
    SecureStore.deleteItemAsync(KEY),
    Promise.resolve().then(() => storage().removeItem(DATA)),
  ]);
  if (results.some(result => result.status === "rejected"))
    throw new Error("기기 채팅 기록을 완전히 지우지 못했습니다.");
}

export async function readVault(binding) {
  const raw = await SecureStore.getItemAsync(KEY);
  if (!raw) return [];
  const saved = JSON.parse(raw);
  if (saved.binding !== binding) return [];
  const cipher = await storage().getItem(DATA);
  if (!cipher) return [];
  const { AESEncryptionKey, AESSealedData, aesDecryptAsync } = require("expo-crypto");
  const key = await AESEncryptionKey.import(saved.key, "base64");
  const bytes = await aesDecryptAsync(AESSealedData.fromCombined(cipher), key);
  const value = JSON.parse(new TextDecoder().decode(bytes));
  return value.binding === binding && Array.isArray(value.rooms) ? value.rooms : [];
}

export async function writeVault(binding, rooms) {
  if (!rooms.length) return eraseVault();
  const { AESEncryptionKey, aesEncryptAsync } = require("expo-crypto");
  const key = await AESEncryptionKey.generate();
  const bytes = new TextEncoder().encode(JSON.stringify({ binding, rooms }));
  const box = await aesEncryptAsync(bytes, key);
  // A new key for each snapshot also rejects rollback to an older ciphertext.
  await storage().setItem(DATA, await box.combined("base64"));
  await SecureStore.setItemAsync(
    KEY,
    JSON.stringify({ binding, key: await key.encoded("base64") }),
    keyOptions
  );
}
