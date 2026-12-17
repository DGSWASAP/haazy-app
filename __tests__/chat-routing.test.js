/* global test, expect, jest */
const React = require("react");
const { create, act } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");

global.IS_REACT_ACT_ENVIRONMENT = true;

test("the SDK 58 tab bar opens the chat tab by route key and respects a prevented press", async () => {
  const tabs = [
    { key: "home-key", name: "home/Home" },
    { key: "chat-key", name: "chat" },
  ];
  const emit = jest.fn(() => ({ defaultPrevented: false }));
  const navigateToTab = jest.fn();
  const prepareChatNavigation = jest.fn();
  const cancelChatNavigation = jest.fn();
  const load = createLoader({
    "@expo/vector-icons": { Ionicons: "Ionicons" },
    "../constants/images": { IMAGES: {} },
    "../services/api/chat/chatApi": { prepareChatNavigation, cancelChatNavigation },
  });
  const BottomMenuBar = load("src/components/BottomMenuBar.js").default;
  let tree;
  await act(async () => {
    tree = create(
      React.createElement(BottomMenuBar, {
        state: { routes: tabs, index: 0 },
        descriptors: { "home-key": { options: {} }, "chat-key": { options: { title: "채팅" } } },
        emitter: { emit },
        navigateToTab,
      })
    );
  });
  try {
    const chat = tree.root.findByProps({ accessibilityLabel: "채팅" });
    emit.mockReturnValueOnce({ defaultPrevented: true });
    chat.props.onPress();
    expect(navigateToTab).not.toHaveBeenCalled();
    expect(prepareChatNavigation).not.toHaveBeenCalled();
    tree.root.findByProps({ accessibilityLabel: "home/Home" }).props.onPress();
    expect(cancelChatNavigation).not.toHaveBeenCalled();
    chat.props.onPress();
    expect(emit).toHaveBeenLastCalledWith({
      type: "tabPress",
      target: "chat-key",
      canPreventDefault: true,
    });
    expect(navigateToTab).toHaveBeenCalledWith("chat-key");
    expect(prepareChatNavigation).toHaveBeenCalledWith();
    expect(prepareChatNavigation.mock.invocationCallOrder[0]).toBeLessThan(
      navigateToTab.mock.invocationCallOrder[0]
    );
    chat.props.onLongPress();
    expect(emit).toHaveBeenLastCalledWith({ type: "tabLongPress", target: "chat-key" });
    expect(prepareChatNavigation).toHaveBeenCalledTimes(1);
    await act(async () => {
      tree.update(
        React.createElement(BottomMenuBar, {
          state: { routes: tabs, index: 1 },
          descriptors: { "home-key": { options: {} }, "chat-key": { options: { title: "채팅" } } },
          emitter: { emit },
          navigateToTab,
        })
      );
    });
    tree.root.findByProps({ accessibilityLabel: "채팅" }).props.onPress();
    expect(prepareChatNavigation).toHaveBeenCalledTimes(1);
    tree.root.findByProps({ accessibilityLabel: "home/Home" }).props.onPress();
    expect(cancelChatNavigation).toHaveBeenCalledTimes(1);
  } finally {
    await act(async () => tree.unmount());
  }
});

test("the chat tab opens the selected conversation in a separate room", async () => {
  const push = jest.fn();
  const prepareChatNavigation = jest.fn();
  const load = createLoader({
    "../../../src/services/api/chat/chatApi": { prepareChatNavigation },
    "../src/components/SessionGate": { default: ({ children }) => children, __esModule: true },
    "expo-router": { useRouter: () => ({ push }) },
    "../../../src/providers/CurrentUserProvider": {
      useCurrentUser: () => ({ identityRevision: 1 }),
    },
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
  expect(prepareChatNavigation).toHaveBeenCalledWith("15", 1);
  expect(prepareChatNavigation.mock.invocationCallOrder[0]).toBeLessThan(
    push.mock.invocationCallOrder[0]
  );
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
  const syncChatMessages = jest.fn(async () => ({ messages, nextCursor: "42", hasMore: false }));
  const markChatRead = jest.fn();
  const getChatRoom = jest.fn(async () => ({
    id: "15",
    name: "서버 채팅방",
    participants: ["opaque-a", "opaque-b"],
    lastReadMessageId: "0",
    members: [],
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
        Platform: { OS: "ios" },
      },
      "../../providers/CurrentUserProvider": {
        useCurrentUser: () => ({
          status: "authenticated",
          profile: { id: 8 },
          identityRevision: 1,
        }),
      },
      "../../services/session": {
        getSession: async () => ({ accessToken: "token", identityRevision: 1 }),
      },
      "./ChatScreen": { default: "ChatScreen", __esModule: true },
      "../../services/api/chat/chatApi": {
        syncChatMessages,
        markChatRead,
        compareChatIds: (left, right) => Number(left) - Number(right),
        getChatRoom,
        getChatApiConfigError: () => null,
      },
      "../../services/api/chat/chatRealtime": {
        watchChatRooms: () => ({ setRooms() {}, close() {} }),
      },
    },
    {
      setInterval: () => 1,
      clearInterval: () => {},
    }
  );
  const ChatRoom = load("app/chat.js").default;
  let tree;
  try {
    await act(async () => {
      tree = create(React.createElement(ChatRoom));
    });
    expect(syncChatMessages).toHaveBeenCalledWith({
      conversationId: "15",
      afterId: "0",
      accessToken: "token",
      signal: expect.any(AbortSignal),
    });
    const props = tree.root.findByType("ChatScreen").props;
    expect(props.conversationName).toBe("서버 채팅방");
    expect(props.initialMessages).toEqual([{ ...messages[0], isRead: false }]);
    expect(props.onSendMessage).toEqual(expect.any(Function));
    expect(markChatRead).not.toHaveBeenCalled();
  } finally {
    if (tree) await act(async () => tree.unmount());
  }
});
