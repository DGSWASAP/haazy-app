import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { listErrands } from "../services/api/errand/errandApi";
import { listLostItems } from "../services/api/lostFound/lostFoundApi";
import { getAccessToken } from "../services/session";

const initial = { items: [], loading: true, error: "" };

export default function useHomePreviews() {
  const [errands, setErrands] = useState(initial);
  const [lost, setLost] = useState(initial);
  const pending = useRef(null);

  const refresh = useCallback(async () => {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setErrands(current => ({ ...current, loading: true, error: "" }));
    setLost(current => ({ ...current, loading: true, error: "" }));
    try {
      const token = await getAccessToken();
      if (controller.signal.aborted) return;
      await Promise.all(
        [
          [
            () => listErrands({ size: 20 }, token, controller.signal).then(page => page.content),
            setErrands,
          ],
          [() => listLostItems(token, controller.signal), setLost],
        ].map(async ([read, setState]) => {
          try {
            const items = await read();
            if (!controller.signal.aborted) setState({ items, loading: false, error: "" });
          } catch (error) {
            if (!controller.signal.aborted)
              setState(current => ({
                ...current,
                loading: false,
                error: error.message || "목록을 불러오지 못했어요.",
              }));
          }
        })
      );
    } catch (error) {
      if (!controller.signal.aborted) {
        const message = error.message || "로그인 정보를 확인하지 못했어요.";
        setErrands(current => ({ ...current, loading: false, error: message }));
        setLost(current => ({ ...current, loading: false, error: message }));
      }
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      refresh();
      return () => pending.current?.abort();
    }, [refresh])
  );

  return { errands, lost, refresh };
}
