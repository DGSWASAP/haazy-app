import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import { Platform } from "react-native";
import { STORAGE_KEYS } from "../constants/storageKeys";
import { validateChatPhoto } from "../services/api/chat/chatPhotoApi";
import { createRequestId } from "../services/requestId";

let picker;
try {
  picker = require("expo-image-picker");
} catch {
  /* A development client may need rebuilding. */
}
let storageTask = Promise.resolve();
function storage(task) {
  const result = storageTask.then(task, task);
  storageTask = result.catch(() => {});
  return result;
}
const forget = intent =>
  storage(async () => {
    if ((await AsyncStorage.getItem(STORAGE_KEYS.PENDING_CHAT_PHOTO)) === intent)
      await AsyncStorage.removeItem(STORAGE_KEYS.PENDING_CHAT_PHOTO);
  });
function release(asset) {
  if (Platform.OS === "web" && asset?.uri?.startsWith("blob:")) URL.revokeObjectURL(asset.uri);
}

export default function useChatPhoto(ownerId, conversationId) {
  const [selection, setSelection] = useState(null),
    [error, setError] = useState(""),
    [picking, setPicking] = useState(false);
  const contextKey = JSON.stringify([ownerId, conversationId]);
  const photo = selection?.contextKey === contextKey ? selection.asset : null;
  const view = useRef(null),
    pending = useRef(null);
  useEffect(() => () => release(photo), [photo]);

  const accept = useCallback(
    (result, scope, recovered = false) => {
      const asset = result?.assets?.[0];
      if (view.current !== scope) {
        release(asset);
        return;
      }
      if (result?.canceled) return;
      try {
        if (result?.code)
          throw new Error(result.message || "사진 선택 결과를 복구하지 못했습니다.");
        validateChatPhoto(asset);
        setSelection({ contextKey, asset: { ...asset, recovered } });
      } catch (error) {
        release(asset);
        setSelection(null);
        setError(error.message || "사진 선택에 실패했습니다.");
      }
    },
    [contextKey]
  );

  useFocusEffect(
    useCallback(() => {
      const scope = {};
      view.current = scope;
      if (Platform.OS === "android" && ownerId && conversationId && picker?.getPendingResultAsync) {
        const operation = {};
        pending.current = operation;
        setPicking(true);
        (async () => {
          let intent;
          try {
            intent = await storage(() => AsyncStorage.getItem(STORAGE_KEYS.PENDING_CHAT_PHOTO));
            if (!intent || view.current !== scope) return;
            const context = JSON.parse(intent);
            if (
              context.ownerId !== ownerId ||
              context.conversationId !== conversationId ||
              typeof context.requestId !== "string"
            )
              return;
            const result = await picker.getPendingResultAsync();
            if (result) accept(result, scope, true);
            await forget(intent);
          } catch (error) {
            if (view.current === scope) setError(error.message || "사진 복구에 실패했습니다.");
          } finally {
            if (pending.current === operation) {
              pending.current = null;
              setPicking(false);
            }
          }
        })();
      }
      return () => {
        if (view.current === scope) view.current = null;
        pending.current = null;
        setPicking(false);
      };
    }, [accept, ownerId, conversationId])
  );

  const select = async () => {
    const scope = view.current;
    if (!scope || pending.current || !ownerId || !conversationId) return;
    if (!picker?.launchImageLibraryAsync) {
      setError("사진 선택을 사용하려면 앱을 최신 개발 빌드로 다시 설치해주세요.");
      return;
    }
    const operation = {};
    pending.current = operation;
    setPicking(true);
    setError("");
    let intent;
    try {
      if (Platform.OS === "android") {
        intent = JSON.stringify({ ownerId, conversationId, requestId: createRequestId() });
        await storage(() => AsyncStorage.setItem(STORAGE_KEYS.PENDING_CHAT_PHOTO, intent));
        if (view.current !== scope) return;
      }
      const result = await picker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: false,
        quality: 1,
        selectionLimit: 1,
      });
      accept(result, scope);
    } catch (error) {
      if (view.current === scope) setError(error.message || "사진 선택에 실패했습니다.");
    } finally {
      if (intent) await forget(intent).catch(() => {});
      if (pending.current === operation) {
        pending.current = null;
        setPicking(false);
      }
    }
  };
  return { photo, select, clear: () => setSelection(null), error, picking };
}
