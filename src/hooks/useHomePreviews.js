import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { listErrands } from "../services/api/errand/errandApi";
import { listLostItems } from "../services/api/lostFound/lostFoundApi";
import { cancelScheduledHomePages } from "../services/prepareHomePages";
import { getAccessToken } from "../services/session";

const initial = { items: [], loading: true, error: "" };

function failed(error, fallback) {
  return current => ({
    items: [401, 403, 404].includes(error.status) ? [] : current.items,
    loading: false,
    error: error.message || fallback,
  });
}

export default function useHomePreviews(searching = false) {
  const [errands, setErrands] = useState(initial);
  const [lost, setLost] = useState(initial);
  const pending = useRef(null);

  const load = useCallback(
    async reuse => {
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
              () =>
                listErrands({ size: 20, reuse }, token, controller.signal).then(
                  page => page.content
                ),
              setErrands,
            ],
            [
              () => listLostItems(token, controller.signal, { preview: !searching, reuse }),
              setLost,
            ],
          ].map(async ([read, setState]) => {
            try {
              const items = await read();
              if (!controller.signal.aborted) setState({ items, loading: false, error: "" });
            } catch (error) {
              if (!controller.signal.aborted) setState(failed(error, "목록을 불러오지 못했어요."));
            }
          })
        );
      } catch (error) {
        if (!controller.signal.aborted) {
          const failure = failed(error, "로그인 정보를 확인하지 못했어요.");
          setErrands(failure);
          setLost(failure);
        }
      }
    },
    [searching]
  );
  const refresh = useCallback(() => load(false), [load]);

  useFocusEffect(
    useCallback(() => {
      cancelScheduledHomePages();
      load(true);
      return () => pending.current?.abort();
    }, [load])
  );

  return { errands, lost, refresh };
}
