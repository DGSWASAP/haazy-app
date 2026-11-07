import { useLocalSearchParams } from "expo-router";
import ConversationInfoScreen from "../src/screens/chat/ConversationInfoScreen";
import SessionGate from "../src/components/SessionGate";

// 표시 정보는 전달받은 채팅방 ID로 서버에서 확인합니다.
export default function ConversationInfoPage() {
  const params = useLocalSearchParams();
  return (
    <SessionGate>
      <ConversationInfoScreen conversationId={params.conversationId} />
    </SessionGate>
  );
}
