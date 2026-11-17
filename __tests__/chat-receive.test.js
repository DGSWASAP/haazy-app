const React = require("react");
const { create, act } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");
global.IS_REACT_ACT_ENVIRONMENT = true;

const pending = () => {
  let resolve;
  const promise = new Promise(done => {
    resolve = done;
  });
  return { promise, resolve };
};
const room = id => ({
  id: String(id),
  name: `채팅방 ${id}`,
  participants: ["opaque-a", "opaque-b"],
  createdAt: "2026-11-07T00:00:00Z",
  unread: null,
  avatar: null,
  lastMessage: null,
  lastReadMessageId: "0",
  members: [],
});

async function mount(file, api = {}, props = {}, params = { conversationId: "15" }) {
  const makeUuid = jest.fn(() => "83ced5c2-1136-4638-9e07-fc72d3efc89f");
  let focused = true,
    currentParams = params,
    nextTimer = 0;
  const intervals = new Map(),
    appListeners = new Set();
  const router = { push: jest.fn(), back: jest.fn() };
  const openNotificationSettings = jest.fn();
  const load = createLoader(
    {
      "react-native": {
        ...Object.fromEntries(
          [
            "View",
            "Text",
            "TextInput",
            "Pressable",
            "Image",
            "ScrollView",
            "ActivityIndicator",
            "KeyboardAvoidingView",
          ].map(type => [type, type])
        ),
        FlatList: props =>
          React.createElement(
            "FlatList",
            props,
            props.ListHeaderComponent,
            props.data.length
              ? props.data.map((item, index) =>
                  React.createElement(
                    React.Fragment,
                    { key: item.id },
                    props.renderItem({ item, index })
                  )
                )
              : props.ListEmptyComponent
          ),
        StyleSheet: { create: styles => styles },
        Platform: { OS: "ios", select: values => values.ios || values.default },
        AppState: {
          currentState: "active",
          addEventListener: (_, listener) => {
            appListeners.add(listener);
            return { remove: () => appListeners.delete(listener) };
          },
        },
        Alert: { alert: jest.fn() },
      },
      "react-native-safe-area-context": {
        SafeAreaView: "SafeAreaView",
        useSafeAreaInsets: () => ({ top: 24, bottom: 0 }),
      },
      "expo-modules-core": { uuid: { v4: makeUuid } },
      "../../providers/CurrentUserProvider": {
        useCurrentUser: () => ({ status: "authenticated", profile: { id: 8 } }),
      },
      "expo-status-bar": { StatusBar: "StatusBar" },
      "@expo/vector-icons": { Ionicons: "Ionicons" },
      "expo-router": {
        useRouter: () => router,
        useLocalSearchParams: () => currentParams,
        // The harness explicitly rerenders when focus changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
        useFocusEffect: callback =>
          React.useEffect(() => (focused ? callback() : undefined), [callback, focused]),
      },
      "../../services/api/chat/chatApi": {
        getChatApiConfigError: () => null,
        CHAT_MESSAGE_LIMIT: 1000,
        compareChatIds: (left, right) => Number(left) - Number(right),
        markChatRead: async () => {},
        ...api,
      },
      "../../components/LiquidGlass": {
        default: ({ children }) => React.createElement("Glass", null, children),
        __esModule: true,
      },
      "../../services/notificationSettings": { openNotificationSettings },
      "expo-blur": {},
      "expo-image-picker": {},
      "expo-linear-gradient": {},
      "@react-native-masked-view/masked-view": {},
    },
    {
      setInterval: callback => {
        const id = ++nextTimer;
        intervals.set(id, callback);
        return id;
      },
      clearInterval: id => intervals.delete(id),
    }
  );
  const Screen = load(file).default;
  let tree;
  await act(async () => {
    tree = create(React.createElement(Screen, props));
  });
  return {
    tree,
    makeUuid,
    intervals,
    router,
    openNotificationSettings,
    async tick() {
      await act(async () => Promise.all([...intervals.values()].map(callback => callback())));
    },
    async state(value) {
      await act(async () => [...appListeners].forEach(listener => listener(value)));
    },
    async focus(value) {
      focused = value;
      await act(async () => tree.update(React.createElement(Screen, props)));
    },
    async params(value) {
      currentParams = value;
      await act(async () => tree.update(React.createElement(Screen, props)));
    },
    async dispose() {
      await act(async () => tree.unmount());
    },
  };
}

test("chat_list_search_and_show_all_keep_server_data_and_open_selected_room", async () => {
  const rooms = [room(15), { ...room(16), name: "분실물 문의", lastMessage: "파란 우산" }];
  const select = jest.fn();
  const h = await mount(
    "src/screens/chat/ConversationListScreen.js",
    { fetchConversations: async () => rooms },
    { onSelectConversation: select }
  );
  try {
    const search = h.tree.root.findByProps({ accessibilityLabel: "대화 검색" });
    await act(async () => search.props.onChangeText("  우산  "));
    expect(h.tree.root.findByType("FlatList").props.data).toEqual([rooms[1]]);
    await act(async () =>
      h.tree.root.findByProps({ accessibilityLabel: "분실물 문의 대화 열기" }).props.onPress()
    );
    expect(select).toHaveBeenCalledWith(rooms[1]);
    await act(async () =>
      h.tree.root.findByProps({ accessibilityLabel: "전체 메시지 보기" }).props.onPress()
    );
    expect(h.tree.root.findByProps({ accessibilityLabel: "대화 검색" }).props.value).toBe("");
    expect(h.tree.root.findByType("FlatList").props.data).toEqual(rooms);
    await act(async () => search.props.onChangeText("없는 방"));
    expect(
      h.tree.root
        .findAllByType("Text")
        .some(node => node.props.children === "검색 결과가 없습니다.")
    ).toBe(true);
    await act(async () =>
      h.tree.root.findByProps({ accessibilityLabel: "검색어 지우기" }).props.onPress()
    );
    expect(h.tree.root.findByType("FlatList").props.data).toEqual(rooms);
  } finally {
    await h.dispose();
  }
});

test("chat_header_opens_notification_settings_and_toggles_room_settings", async () => {
  const h = await mount("src/screens/chat/ConversationListScreen.js", {
    fetchConversations: async () => [room(15), room(16)],
  });
  try {
    await act(async () =>
      h.tree.root.findByProps({ accessibilityLabel: "알림 설정" }).props.onPress()
    );
    expect(h.openNotificationSettings).toHaveBeenCalledTimes(1);
    expect(h.tree.root.findAllByProps({ accessibilityLabel: "채팅방 15 설정" })).toHaveLength(0);
    await act(async () => h.tree.root.findByProps({ accessibilityLabel: "설정" }).props.onPress());
    expect(h.router.push).not.toHaveBeenCalled();
    expect(
      h.tree.root.findByProps({ accessibilityLabel: "설정" }).props.accessibilityState.expanded
    ).toBe(true);
    expect(h.tree.root.findAllByProps({ accessibilityLabel: "채팅방 15 설정" })).toHaveLength(1);
    expect(h.tree.root.findAllByProps({ accessibilityLabel: "채팅방 16 설정" })).toHaveLength(1);
    await act(async () => h.tree.root.findByProps({ accessibilityLabel: "설정" }).props.onPress());
    expect(h.tree.root.findAllByProps({ accessibilityLabel: "채팅방 15 설정" })).toHaveLength(0);
    expect(
      h.tree.root.findByProps({ accessibilityLabel: "설정" }).props.accessibilityState.expanded
    ).toBe(false);
  } finally {
    await h.dispose();
  }
});

test("room_settings_are_separate_buttons_and_open_only_the_selected_rooms_info", async () => {
  const select = jest.fn();
  const h = await mount(
    "src/screens/chat/ConversationListScreen.js",
    {
      fetchConversations: async () => [room(15), room(16)],
    },
    { onSelectConversation: select }
  );
  try {
    await act(async () => h.tree.root.findByProps({ accessibilityLabel: "설정" }).props.onPress());
    const settings = h.tree.root.findByProps({ accessibilityLabel: "채팅방 16 설정" });
    expect(settings.parent.type).toBe("View");
    expect(settings.parent.children.at(-1)).toBe(settings);
    await act(async () => settings.props.onPress());
    expect(select).not.toHaveBeenCalled();
    expect(h.router.push).toHaveBeenCalledWith({
      pathname: "/info",
      params: { conversationId: "16" },
    });
    await act(async () =>
      h.tree.root.findByProps({ accessibilityLabel: "대화 검색" }).props.onChangeText("15")
    );
    expect(h.tree.root.findAllByProps({ accessibilityLabel: "채팅방 16 설정" })).toHaveLength(0);
    expect(h.tree.root.findAllByProps({ accessibilityLabel: "채팅방 15 설정" })).toHaveLength(1);
    await h.tick();
    expect(h.tree.root.findAllByProps({ accessibilityLabel: "채팅방 15 설정" })).toHaveLength(1);
    await act(async () =>
      h.tree.root.findByProps({ accessibilityLabel: "채팅방 15 대화 열기" }).props.onPress()
    );
    expect(select).toHaveBeenCalledWith(room(15));
  } finally {
    await h.dispose();
  }
});

test("conversation_row_only_marks_server_confirmed_unread_messages", async () => {
  const h = await mount("src/screens/chat/ConversationListScreen.js", {
    fetchConversations: async () => [
      room(15),
      { ...room(16), unread: true, lastMessage: "새 메시지" },
    ],
  });
  try {
    expect(h.tree.root.findAllByProps({ accessibilityLabel: "읽지 않은 메시지" })).toHaveLength(1);
    expect(
      h.tree.root
        .findAllByType("Text")
        .some(node => node.props.children === "대화 내용을 확인하세요")
    ).toBe(true);
  } finally {
    await h.dispose();
  }
});

test("authoritative_room_list_removes_missing_rooms_and_polling_stops_offscreen", async () => {
  let response = [room(15), room(16)];
  const fetchConversations = jest.fn(async () => response);
  const h = await mount("src/screens/chat/ConversationListScreen.js", { fetchConversations });
  try {
    expect(h.tree.root.findByType("FlatList").props.data.map(item => item.id)).toEqual([
      "15",
      "16",
    ]);
    response = [room(16)];
    await h.tick();
    expect(h.tree.root.findByType("FlatList").props.data.map(item => item.id)).toEqual(["16"]);
    await h.state("background");
    expect(h.intervals.size).toBe(0);
    await h.state("active");
    expect(h.intervals.size).toBe(1);
    await h.focus(false);
    expect(h.intervals.size).toBe(0);
    const calls = fetchConversations.mock.calls.length;
    await h.tick();
    expect(fetchConversations).toHaveBeenCalledTimes(calls);
  } finally {
    await h.dispose();
  }
});

test("a_rooms_late_messages_cannot_replace_another_rooms_history", async () => {
  const first = pending();
  const syncChatMessages = jest.fn(({ conversationId }) =>
    conversationId === "15"
      ? first.promise
      : Promise.resolve({
          messages: [{ id: "42", text: "두 번째 방", from: "unknown" }],
          nextCursor: "42",
          hasMore: false,
        })
  );
  const h = await mount("src/screens/chat/ChatRoomScreen.js", {
    getChatRoom: async id => room(id),
    syncChatMessages,
  });
  try {
    await h.params({ conversationId: "16" });
    await act(async () => first.resolve([{ id: "41", text: "이전 방", from: "unknown" }]));
    const data = h.tree.root.findByType("FlatList").props.data;
    expect(data.map(item => item.text)).toEqual(["두 번째 방"]);
    await h.focus(false);
    expect(h.intervals.size).toBe(0);
  } finally {
    first.resolve([]);
    await h.dispose();
  }
});

test("missing_send_callback_disables_composer_instead_of_creating_local_success", async () => {
  const h = await mount(
    "src/screens/chat/ChatScreen.js",
    {},
    { conversationName: "채팅방", conversationId: "15", initialMessages: [] }
  );
  try {
    expect(h.tree.root.findByProps({ accessibilityLabel: "메시지 입력" }).props.editable).toBe(
      false
    );
    await act(async () =>
      h.tree.root
        .findByProps({ accessibilityLabel: "메시지 입력" })
        .props.onChangeText("보내지 않은 메시지")
    );
    await act(async () =>
      h.tree.root.findByProps({ accessibilityLabel: "메시지 보내기" }).props.onPress()
    );
    expect(h.tree.root.findByType("FlatList").props.data).toEqual([]);
    await act(async () =>
      h.tree.root.findByProps({ accessibilityLabel: "채팅 정보" }).props.onPress()
    );
    expect(h.router.push).toHaveBeenCalledWith({
      pathname: "/info",
      params: { conversationId: "15" },
    });
  } finally {
    await h.dispose();
  }
});

test("failed_send_preserves_exact_draft_and_duplicate_presses_do_not_send_twice", async () => {
  const request = pending();
  const send = jest.fn(() => request.promise);
  const sent = jest.fn();
  const h = await mount(
    "src/screens/chat/ChatScreen.js",
    {},
    { onSendMessage: send, onMessageSent: sent, initialMessages: [] }
  );
  try {
    await act(async () =>
      h.tree.root
        .findByProps({ accessibilityLabel: "메시지 입력" })
        .props.onChangeText("  작성 중인 초안  ")
    );
    const button = h.tree.root.findByProps({ accessibilityLabel: "메시지 보내기" });
    let sending;
    await act(async () => {
      sending = button.props.onPress();
      button.props.onPress();
    });
    expect(send).toHaveBeenCalledTimes(1);
    expect(h.tree.root.findByProps({ accessibilityLabel: "메시지 입력" }).props.editable).toBe(
      false
    );
    await act(async () => {
      request.resolve(false);
      await sending;
    });
    expect(h.tree.root.findByProps({ accessibilityLabel: "메시지 입력" }).props.value).toBe(
      "  작성 중인 초안  "
    );
    expect(h.tree.root.findByType("FlatList").props.data).toEqual([]);
    expect(sent).not.toHaveBeenCalled();
    await act(async () => button.props.onPress());
    expect(send.mock.calls[1][0].requestId).toBe(send.mock.calls[0][0].requestId);
    expect(h.makeUuid).toHaveBeenCalledTimes(1);
    expect(
      h.tree.root.findAllByType("Text").some(node => node.props.accessibilityRole === "alert")
    ).toBe(true);
  } finally {
    request.resolve(false);
    await h.dispose();
  }
});

test("invalid_room_route_does_not_poll_or_read_an_arbitrary_room", async () => {
  const syncChatMessages = jest.fn(),
    getChatRoom = jest.fn();
  const h = await mount(
    "src/screens/chat/ChatRoomScreen.js",
    { getChatRoom, syncChatMessages },
    {},
    { conversationId: ["15", "16"] }
  );
  try {
    expect(syncChatMessages).not.toHaveBeenCalled();
    expect(getChatRoom).not.toHaveBeenCalled();
    expect(h.intervals.size).toBe(0);
  } finally {
    await h.dispose();
  }
});

test("room_failure_does_not_sync_messages_before_membership_is_confirmed", async () => {
  const syncChatMessages = jest.fn();
  const h = await mount("src/screens/chat/ChatRoomScreen.js", {
    getChatRoom: async () => {
      throw new Error("방 정보 오류");
    },
    syncChatMessages,
  });
  try {
    await h.focus(false);
    expect(syncChatMessages).not.toHaveBeenCalled();
    expect(
      h.tree.root
        .findAllByType("Text")
        .some(node => node.props.children === "메시지를 불러오는 중...")
    ).toBe(false);
  } finally {
    await h.dispose();
  }
});

test("room_merges_sent_and_synced_messages_once_and_marks_the_synced_cursor_read", async () => {
  const first = { id: "42", text: "받은 메시지", senderId: "9", senderNickname: "친구" };
  const sent = { id: "43", text: "보낸 메시지", senderId: "8" };
  const syncChatMessages = jest.fn(async ({ afterId }) => {
    if (afterId === "0") return { messages: [first], nextCursor: "42", hasMore: true };
    if (afterId === "42" && syncChatMessages.mock.calls.length > 2)
      return { messages: [sent], nextCursor: "43", hasMore: false };
    return { messages: [], nextCursor: afterId, hasMore: false };
  });
  let members = [{ id: 9, lastReadMessageId: 0 }];
  const markChatRead = jest.fn(async () => {});
  const createChatMessage = jest.fn(async () => sent);
  const h = await mount("src/screens/chat/ChatRoomScreen.js", {
    getChatRoom: async () => ({ ...room(15), members }),
    syncChatMessages,
    markChatRead,
    createChatMessage,
  });
  try {
    expect(syncChatMessages.mock.calls.map(([request]) => request.afterId)).toEqual(["0", "42"]);
    const input = h.tree.root.findByProps({ accessibilityLabel: "메시지 입력" });
    await act(async () => input.props.onChangeText(sent.text));
    await act(async () =>
      h.tree.root.findByProps({ accessibilityLabel: "메시지 보내기" }).props.onPress()
    );
    expect(createChatMessage).toHaveBeenCalledWith({
      conversationId: "15",
      content: sent.text,
      requestId: h.makeUuid.mock.results[0].value,
      signal: expect.any(AbortSignal),
    });
    expect(input.props.value).toBe("");
    const messageList = () => h.tree.root.findByType("FlatList").props.data;
    expect(messageList().map(({ id, from }) => [id, from])).toEqual([
      ["43", "user"],
      ["42", "other"],
    ]);
    members = [{ id: 9, lastReadMessageId: 43 }];
    await h.tick();
    expect(messageList().map(message => message.id)).toEqual(["43", "42"]);
    expect(messageList()[0].isRead).toBe(true);
    expect(markChatRead.mock.calls.map(([, cursor]) => cursor)).toEqual(["42", "43"]);
  } finally {
    await h.dispose();
  }
});
