import SessionGate from "../../../src/components/SessionGate";
import { useCurrentUser } from "../../../src/providers/CurrentUserProvider";
import NotificationInboxScreen from "../../../src/screens/chat/NotificationInboxScreen";

export default function NotificationInbox() {
  const { identityRevision } = useCurrentUser();
  return (
    <SessionGate>
      <NotificationInboxScreen key={identityRevision} />
    </SessionGate>
  );
}
