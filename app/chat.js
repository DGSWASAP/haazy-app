import SessionGate from "../src/components/SessionGate";
import ChatRoomScreen from "../src/screens/chat/ChatRoomScreen";

export default function ChatRoom() {
  return (
    <SessionGate>
      <ChatRoomScreen />
    </SessionGate>
  );
}
