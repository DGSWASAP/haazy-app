import { useGlobalSearchParams, usePathname, useRouter } from "expo-router";
import { useEffect, useRef } from "react";
import { Alert, AppState } from "react-native";
import { useCurrentUser } from "../providers/CurrentUserProvider";
import { ROUTES } from "../routes/routes";
import { retryPreviousSessionLogouts } from "../services/api/api";
import { startPushLifecycle } from "../services/pushRegistration";
import { subscribeSession } from "../services/session";

export default function PushNotifications() {
  const { status, profile, identityRevision } = useCurrentUser();
  const userId = profile?.id;
  const router = useRouter();
  const pathname = usePathname();
  const { conversationId } = useGlobalSearchParams();
  const currentRoom = useRef(null);
  const loginRevision = useRef(null);
  useEffect(() => {
    currentRoom.current = pathname === ROUTES.CHAT_ROOM ? conversationId : null;
  }, [pathname, conversationId]);
  useEffect(
    () =>
      subscribeSession((token, event) => {
        if (event.reason === "login") loginRevision.current = event.identityRevision;
      }),
    []
  );
  useEffect(() => {
    retryPreviousSessionLogouts();
    const subscription = AppState.addEventListener("change", state => {
      if (state === "active") retryPreviousSessionLogouts();
    });
    return () => subscription.remove();
  }, []);
  useEffect(() => {
    if (status !== "authenticated" || !userId) return;
    return startPushLifecycle({
      userId,
      identityRevision,
      freshLogin: loginRevision.current === identityRevision,
      onNavigate: target => router.push(target),
      onForegroundMessage(target, open) {
        const chat = target.pathname === ROUTES.CHAT_ROOM;
        const invitation = target.pathname === ROUTES.NOTIFICATION_INBOX;
        if (chat && target.params.conversationId === currentRoom.current) return;
        Alert.alert(
          "haazy",
          invitation
            ? "새 채팅방 초대가 도착했어요."
            : chat
              ? "새 채팅 메시지가 도착했어요."
              : "심부름 처리 상태가 변경됐어요.",
          [
            { text: "닫기", style: "cancel" },
            { text: "열기", onPress: open },
          ]
        );
      },
    });
  }, [status, userId, identityRevision, router]);
  return null;
}
