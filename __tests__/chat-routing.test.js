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
    id: "conversation-1",
    name: "Alex",
  });
  expect(push).toHaveBeenCalledWith({
    pathname: ROUTES.CHAT_ROOM,
    params: { conversationId: "conversation-1", partnerName: "Alex", partnerAvatar: "" },
  });
  await act(async () => tree.unmount());
});

test("the chat room route loads and sends messages for the selected conversation", async () => {
  const fetchChatMessages = jest.fn(async () => []);
  const savedMessage = { id: "message-1", text: "hello", from: "user" };
  const createChatMessage = jest.fn(async () => savedMessage);
  const publishConversationUpdate = jest.fn();
  const load = createLoader(
    {
      "../src/components/SessionGate": { default: ({ children }) => children, __esModule: true },
      "expo-router": {
        useLocalSearchParams: () => ({ conversationId: "conversation-1", partnerName: "Alex" }),
      },
      "./ChatScreen": { default: "ChatScreen", __esModule: true },
      "../../services/api/chat/chatApi": {
        fetchChatMessages,
        createChatMessage,
        getChatApiConfigError: () => null,
      },
      "../../services/api/chat/conversationEvents": { publishConversationUpdate },
    },
    { setInterval: () => 1, clearInterval: () => {} }
  );
  const ChatRoom = load("app/chat.js").default;
  let tree;
  await act(async () => {
    tree = create(React.createElement(ChatRoom));
  });
  expect(fetchChatMessages).toHaveBeenCalledWith({ conversationId: "conversation-1" });
  expect(tree.root.findByType("ChatScreen").props.partnerName).toBe("Alex");
  await act(async () => {
    expect(await tree.root.findByType("ChatScreen").props.onSendMessage({ text: "hello" })).toBe(
      true
    );
  });
  expect(createChatMessage).toHaveBeenCalledWith({
    conversationId: "conversation-1",
    message: { text: "hello" },
  });
  expect(tree.root.findByType("ChatScreen").props.initialMessages).toEqual([savedMessage]);
  tree.root.findByType("ChatScreen").props.onMessageSent(savedMessage);
  expect(publishConversationUpdate).toHaveBeenCalledWith(
    expect.objectContaining({ id: "conversation-1", name: "Alex", lastMessage: "hello" })
  );
  await act(async () => tree.unmount());
});
