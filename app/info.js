import { useLocalSearchParams } from "expo-router";
import ConversationInfoScreen from "../src/screens/chat/ConversationInfoScreen";
import SessionGate from "../src/components/SessionGate";
import { useCurrentUser } from "../src/providers/CurrentUserProvider";

// 표시 정보는 전달받은 채팅방 ID로 서버에서 확인합니다.
export default function ConversationInfoPage() {
  const { conversationId } = useLocalSearchParams();
  const { identityRevision } = useCurrentUser();
  return (
    <SessionGate>
      <ConversationInfoScreen
        key={JSON.stringify([identityRevision, conversationId])}
        conversationId={conversationId}
      />
    </SessionGate>
  );
}
