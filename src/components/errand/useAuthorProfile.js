import { useEffect, useState } from "react";
import { getPublicProfile } from "@services/api/mypageApi";
import { getAccessToken } from "@services/session";
import useScopedRead from "../../hooks/useScopedRead";

/** 심부름 작성자의 공개 프로필. 불러오는 중이면 undefined, 실패하면 null. */
export function useAuthorProfile(userId) {
  const read = useScopedRead();
  const [loaded, setLoaded] = useState(null);
  const validUser = Number.isSafeInteger(userId) && userId > 0;

  useEffect(() => {
    if (!validUser) return;
    const controller = new AbortController();
    (async () => {
      try {
        const profile = await read("author:" + userId, controller.signal, async signal => {
          const token = await getAccessToken();
          if (signal.aborted) return null;
          return getPublicProfile(userId, { size: 1 }, token, signal);
        });
        if (!controller.signal.aborted) setLoaded({ userId, profile });
      } catch {
        // 공개 프로필은 부가 정보라서 실패해도 심부름 상세는 그대로 보여준다.
        if (!controller.signal.aborted) setLoaded({ userId, profile: null });
      }
    })();
    return () => controller.abort();
  }, [userId, validUser, read]);

  if (!validUser) return null;
  return loaded?.userId === userId ? loaded.profile : undefined;
}
