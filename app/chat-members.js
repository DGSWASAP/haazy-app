import { useLocalSearchParams } from "expo-router";
import SessionGate from "../src/components/SessionGate";
import { useCurrentUser } from "../src/providers/CurrentUserProvider";
import ConversationMembersScreen from "../src/screens/chat/ConversationMembersScreen";

export default function ConversationMembersPage() {
  const { conversationId } = useLocalSearchParams();
  const { identityRevision } = useCurrentUser();
  return (
    <SessionGate>
      <ConversationMembersScreen
        key={JSON.stringify([identityRevision, conversationId])}
        conversationId={conversationId}
      />
    </SessionGate>
  );
}
