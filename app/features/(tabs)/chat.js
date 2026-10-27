import { useRouter } from "expo-router";
import ConversationListScreen from "../../../src/screens/chat/ConversationListScreen";
import { ROUTES } from "../../../src/routes/routes";

// 대화 선택 시 필요한 상대 정보를 채팅 라우트로 전달합니다.
export default function ChatPage() {
  const router = useRouter();

  return (
    <ConversationListScreen
      onSelectConversation={conversation =>
        router.push({
          pathname: ROUTES.CHAT_ROOM,
          params: {
            conversationId: conversation.id,
            partnerName: conversation.name,
            partnerAvatar: conversation.avatar || "",
          },
        })
      }
    />
  );
}
