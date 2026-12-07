import { useCallback, useRef } from "react";
import { useFocusEffect } from "expo-router";
import { useIdentityRevision } from "../providers/CurrentUserProvider";
import { getSession } from "../services/session";

// 화면을 연 계정의 세션만 사용하며 화면 이탈 후 요청·응답을 취소한다.
export default function useAccountScope() {
  const identityRevision = useIdentityRevision();
  const scope = useRef(null);
  useFocusEffect(
    useCallback(() => {
      const controller = new AbortController();
      scope.current = { controller, identityRevision };
      return () => {
        controller.abort();
        scope.current = null;
      };
    }, [identityRevision])
  );
  return useCallback(async () => {
    const view = scope.current;
    const controller = view?.controller;
    const session = await getSession();
    if (
      !controller ||
      controller.signal.aborted ||
      scope.current !== view ||
      !session ||
      session.identityRevision !== identityRevision
    )
      throw new Error("로그인 또는 화면이 변경되었습니다. 다시 확인해주세요.");
    return { token: session.accessToken, signal: controller.signal };
  }, [identityRevision]);
}
