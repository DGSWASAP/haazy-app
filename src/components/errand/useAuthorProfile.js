import { useEffect, useState } from "react";
import { getPublicProfile } from "@services/api/mypageApi";
import { getAccessToken } from "@services/session";

/** 심부름 작성자의 공개 프로필. 불러오는 중이면 undefined, 실패하면 null. */
export function useAuthorProfile(userId) {
  const [profile, setProfile] = useState(undefined);
  useEffect(() => {
    const controller = new AbortController();
    setProfile(undefined);
    if (!Number.isSafeInteger(userId) || userId <= 0) {
      setProfile(null);
      return undefined;
    }
    (async () => {
      try {
        const result = await getPublicProfile(userId, await getAccessToken(), controller.signal);
        if (!controller.signal.aborted) setProfile(result);
      } catch {
        // 공개 프로필은 부가 정보라서 실패해도 심부름 상세는 그대로 보여준다.
        if (!controller.signal.aborted) setProfile(null);
      }
    })();
    return () => controller.abort();
  }, [userId]);
  return profile;
}
