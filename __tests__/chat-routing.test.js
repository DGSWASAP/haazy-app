/* global test, expect, jest */
const React = require("react");
const { create, act } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");

global.IS_REACT_ACT_ENVIRONMENT = true;

test("the chat tab opens the selected conversation in a separate room", async () => {
  const push = jest.fn();
  const load = createLoader({
    "../src/components/SessionGate": { default: ({ children }) => children, __esModule: true },
    "expo-router": { useRouter: () => ({ push }) },
    "../../../src/screens/chat/ConversationListScreen": {
      default: "ConversationListScreen",
      __esModule: true,
    },
  });
  const ChatTab = load("app/features/(tabs)/chat.js").default;
  const { ROUTES } = load("src/routes/routes.js");
  let tree;
  await act(async () => {
    tree = create(React.createElement(ChatTab));
  });
  tree.root.findByType("ConversationListScreen").props.onSelectConversation({
    id: "15",
    name: "Alex",
  });
  expect(push).toHaveBeenCalledWith({
    pathname: ROUTES.CHAT_ROOM,
    params: { conversationId: "15" },
  });
  await act(async () => tree.unmount());
});

test("chat_room_loads_server_room_title_and_never_treats_route_names_as_identity", async () => {
  const messages = [
    {
      id: "42",
      text: "안녕하세요",
      from: "unknown",
      senderUsername: "opaque-a",
      createdAt: "2026-11-07T00:00:00Z",
    },
  ];
  const fetchChatMessages = jest.fn(async () => messages);
  const getChatRoom = jest.fn(async () => ({
    id: "15",
    name: "서버 채팅방",
    participants: ["opaque-a", "opaque-b"],
  }));
  const load = createLoader(
    {
      "../src/components/SessionGate": { default: ({ children }) => children, __esModule: true },
      "expo-router": {
        useLocalSearchParams: () => ({
          conversationId: "15",
          partnerName: "위조된 이름",
          partnerAvatar: "https://example.com/fake.png",
        }),
        useFocusEffect: callback => React.useEffect(callback, [callback]),
      },
      "react-native": {
        AppState: { currentState: "active", addEventListener: () => ({ remove: () => {} }) },
      },
      "./ChatScreen": { default: "ChatScreen", __esModule: true },
      "../../services/api/chat/chatApi": {
        fetchChatMessages,
        getChatRoom,
        getChatApiConfigError: () => null,
        CHAT_SEND_UNAVAILABLE_REASON: "메시지 전송은 준비 중입니다.",
      },
    },
    { setInterval: () => 1, clearInterval: () => {} }
  );
  const ChatRoom = load("app/chat.js").default;
  let tree;
  try {
    await act(async () => {
      tree = create(React.createElement(ChatRoom));
    });
    expect(fetchChatMessages).toHaveBeenCalledWith({
      conversationId: "15",
      signal: expect.any(AbortSignal),
    });
    const props = tree.root.findByType("ChatScreen").props;
    expect(props.conversationName).toBe("서버 채팅방");
    expect(props.initialMessages).toEqual(messages);
    expect(props.onSendMessage).toBeUndefined();
    expect(props.sendUnavailableReason).toContain("준비 중");
  } finally {
    if (tree) await act(async () => tree.unmount());
  }
});
