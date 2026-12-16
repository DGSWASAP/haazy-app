import { useRouter } from "expo-router";
import ConversationListScreen from "../../../src/screens/chat/ConversationListScreen";
import { useCurrentUser } from "../../../src/providers/CurrentUserProvider";
import { ROUTES } from "../../../src/routes/routes";
import { prepareChatNavigation } from "../../../src/services/api/chat/chatApi";

// 표시 정보는 방 ID로 서버에서 다시 확인합니다.
export default function ChatPage() {
  const router = useRouter();
  const { identityRevision } = useCurrentUser();

  return (
    <ConversationListScreen
      key={identityRevision}
      onSelectConversation={conversation => {
        prepareChatNavigation(conversation.id, identityRevision);
        router.push({
          pathname: ROUTES.CHAT_ROOM,
          params: {
            conversationId: conversation.id,
          },
        });
      }}
    />
  );
}
