import { useLocalSearchParams } from "expo-router";
import ConversationInfoScreen from "../src/screens/chat/ConversationInfoScreen";
import SessionGate from "../src/components/SessionGate";

// 채팅에서 전달받은 상대 정보를 임시 정보 화면에 표시합니다.
export default function ConversationInfoPage() {
  const params = useLocalSearchParams();
  return (
    <SessionGate>
      <ConversationInfoScreen
        partnerName={params.partnerName || "상대방"}
        partnerAvatar={params.partnerAvatar || ""}
      />
    </SessionGate>
  );
}
