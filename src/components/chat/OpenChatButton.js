import { useRef, useState } from "react";
import { useRouter } from "expo-router";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { PrimaryButton } from "../PrimaryButton";
import useAccountScope from "../../hooks/useAccountScope";
import { useCurrentUser } from "../../providers/CurrentUserProvider";
import { ROUTES } from "../../routes/routes";
import {
  openDirectChat,
  openErrandInquiry,
  openLostItemInquiry,
} from "../../services/api/chat/chatApi";

const openers = {
  DIRECT: openDirectChat,
  ERRAND: openErrandInquiry,
  LOST_ITEM: openLostItemInquiry,
};

export default function OpenChatButton({
  kind,
  targetId,
  children,
  style,
  accessibilityLabel = "대화하기",
}) {
  const router = useRouter(),
    capture = useAccountScope();
  const { profile } = useCurrentUser();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const pending = useRef(false);
  if (kind === "DIRECT" && String(profile?.id) === String(targetId))
    return children ? <View style={[{ flex: 1 }, style]}>{children}</View> : null;
  const open = async () => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    let scope;
    try {
      scope = await capture();
      const room = await openers[kind](targetId, scope.token, scope.signal);
      if (!scope.signal.aborted)
        router.push({ pathname: ROUTES.CHAT_ROOM, params: { conversationId: room.id } });
    } catch (error) {
      if (!scope?.signal.aborted)
        setError(
          error.status === 409
            ? "현재 새 문의를 시작할 수 없습니다. 이미 참여한 대화는 채팅 목록에서 확인해주세요."
            : error.message || "대화를 열지 못했습니다."
        );
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };
  return (
    <View style={[{ gap: 8 }, children && { flex: 1 }]}>
      {children ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel}
          accessibilityHint="이 회원과의 대화를 엽니다"
          accessibilityState={{ busy, disabled: busy }}
          disabled={busy}
          onPress={open}
          style={({ pressed }) => [style, pressed && { opacity: 0.7 }]}
        >
          {children}
          {busy ? <ActivityIndicator accessibilityLabel="대화 여는 중" /> : null}
        </Pressable>
      ) : (
        <PrimaryButton
          title={kind === "DIRECT" ? "대화하기" : "작성자에게 문의하기"}
          loading={busy}
          onPress={open}
        />
      )}
      {error ? <Text accessibilityRole="alert">{error}</Text> : null}
    </View>
  );
}
