import { useRouter } from "expo-router";
import ConversationListScreen from "../../../src/screens/chat/ConversationListScreen";
import { ROUTES } from "../../../src/routes/routes";

// 표시 정보는 방 ID로 서버에서 다시 확인합니다.
export default function ChatPage() {
  const router = useRouter();

  return (
    <ConversationListScreen
      onSelectConversation={conversation =>
        router.push({
          pathname: ROUTES.CHAT_ROOM,
          params: {
            conversationId: conversation.id,
          },
        })
      }
    />
  );
}
