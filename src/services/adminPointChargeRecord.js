import { BASE_URL } from "@constants/api";
import { STORAGE_KEYS } from "@constants/storageKeys";
import { MAX_POINT_CHARGE } from "@services/api/admin/adminApi";
import { createRequestId } from "@services/requestId";
import { CryptoDigestAlgorithm, digestStringAsync } from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { positiveId } from "./api/id";
import { withCurrentSession } from "./session";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const activeCharges = new Set();
const nativeStorage = {
  getItem: SecureStore.getItemAsync,
  setItem: SecureStore.setItemAsync,
  removeItem: SecureStore.deleteItemAsync,
};

export async function withAdminPointChargeRecord(
  { adminId, recipientId, amount, identityRevision },
  submit
) {
  if (!Number.isInteger(amount) || amount <= 0 || amount > MAX_POINT_CHARGE)
    throw new Error("충전할 포인트를 확인해주세요.");

  const tuple = JSON.stringify([BASE_URL, positiveId(adminId), positiveId(recipientId), amount]);
  const digest = await digestStringAsync(CryptoDigestAlgorithm.SHA256, tuple);
  const key = `${STORAGE_KEYS.PENDING_ADMIN_POINT_CHARGE}.${digest}`;
  const charge = async storage => {
    const requestId = await withCurrentSession(identityRevision, async () => {
      const stored = await storage.getItem(key);
      if (stored !== null) {
        if (!UUID.test(stored)) throw new Error("기존 충전 재시도 기록을 확인할 수 없습니다.");
        return stored;
      }
      const id = createRequestId();
      await storage.setItem(key, id);
      return id;
    });
    // Submitting can refresh the token, so it runs outside the session storage queue.
    if (await submit(requestId)) {
      await withCurrentSession(identityRevision, async () => {
        if ((await storage.getItem(key)) === requestId) await storage.removeItem(key);
      });
    }
    return true;
  };

  if (Platform.OS === "web") {
    const locks = globalThis.navigator?.locks;
    if (!locks)
      throw new Error("이 브라우저에서는 충전 재시도 기록을 안전하게 저장할 수 없습니다.");
    return locks.request(key, { ifAvailable: true }, lock =>
      lock ? charge(globalThis.localStorage) : false
    );
  }

  if (activeCharges.has(key)) return false;
  activeCharges.add(key);
  try {
    return await charge(nativeStorage);
  } finally {
    activeCharges.delete(key);
  }
}
