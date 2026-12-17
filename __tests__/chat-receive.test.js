/* global test, expect, jest */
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

test("room pages retain older rooms on refresh and retry a failed next page without dropping the list", async () => {
  let failed = false;
  const pages = jest.fn(async ({ page }) => {
    if (page === 1 && !failed) {
      failed = true;
      throw new Error("다음 페이지 실패");
    }
    return { content: [room(page === 0 ? 15 : 16)], page, hasNext: page === 0 };
  });
  const h = await mount("src/screens/chat/ConversationListScreen.js", {
    fetchConversationPage: pages,
  });
  try {
    await act(async () =>
      h.tree.root.findByProps({ accessibilityLabel: "대화 더 불러오기" }).props.onPress()
    );
    expect(h.tree.root.findByType("FlatList").props.data.map(item => item.id)).toEqual(["15"]);
    await act(async () =>
      h.tree.root.findByProps({ accessibilityLabel: "채팅방 다시 불러오기" }).props.onPress()
    );
    expect(pages.mock.calls.map(([value]) => value.page)).toEqual([0, 1, 1]);
    await h.tick();
    expect(h.tree.root.findByType("FlatList").props.data.map(item => item.id)).toEqual([
      "15",
      "16",
    ]);
    expect(pages.mock.calls.slice(-2).map(([value]) => value.page)).toEqual([0, 1]);
  } finally {
    await h.dispose();
  }
});

test.each([{ status: 401 }, { status: 403 }, { code: "SESSION_CHANGED" }])(
  "refresh keeps unchanged rooms and clears them on access loss %j",
  async denied => {
    let unread = false;
    let error;
    const pages = jest.fn(async ({ page }) => {
      if (error) throw Object.assign(new Error("다시 시도"), error);
      return { content: [{ ...room(15 + page), unread }], page, hasNext: page === 0 };
    });
    const h = await mount("src/screens/chat/ConversationListScreen.js", {
      fetchConversationPage: pages,
    });
    const rows = () => h.tree.root.findByType("FlatList").props.data;
    try {
      const initial = rows();
      await h.tick();
      expect(pages).toHaveBeenCalledTimes(2);
      expect(rows()).toBe(initial);
      unread = true;
      await act(async () => h.sockets[0].onUpdate("15"));
      const updated = rows();
      expect(updated[0].unread).toBe(true);
      expect(updated).not.toBe(initial);
      error = { status: 503 };
      await h.tick();
      expect(rows()).toBe(updated);
      expect(h.sockets[0].close).not.toHaveBeenCalled();
      error = denied;
      await act(async () =>
        h.tree.root.findByProps({ accessibilityLabel: "대화 더 불러오기" }).props.onPress()
      );
      expect(rows()).toEqual([]);
      expect(h.sockets[0].close).toHaveBeenCalledTimes(1);
      error = null;
      await act(async () =>
        h.tree.root.findByProps({ accessibilityLabel: "채팅방 다시 불러오기" }).props.onPress()
      );
      expect(pages.mock.calls.at(-1)[0].page).toBe(0);
      expect(h.sockets[1].setRooms).toHaveBeenCalledWith(["15"]);
      expect(rows()).toEqual(updated);
      expect(rows()).not.toBe(updated);
    } finally {
      await h.dispose();
    }
  }
);

test("denied room access drops a queued socket refresh and waits for a new request", async () => {
  const waiting = pending();
  const fetchConversations = jest
    .fn(async () => [room(16)])
    .mockResolvedValueOnce([room(15)])
    .mockImplementationOnce(async () => {
      await waiting.promise;
      throw Object.assign(new Error("권한 없음"), { status: 403 });
    });
  const h = await mount("src/screens/chat/ConversationListScreen.js", { fetchConversations });
  const rows = () => h.tree.root.findByType("FlatList").props.data;
  try {
    let request;
    await act(async () => {
      request = h.sockets[0].onUpdate("15");
      await h.sockets[0].onUpdate("15");
    });
    expect(fetchConversations).toHaveBeenCalledTimes(2);
    expect(rows()[0].id).toBe("15");
    await act(async () => {
      waiting.resolve();
      await request;
    });
    expect(rows()).toEqual([]);
    expect(fetchConversations).toHaveBeenCalledTimes(2);
    expect(h.sockets[0].close).toHaveBeenCalledTimes(1);
    await act(async () =>
      h.tree.root.findByProps({ accessibilityLabel: "채팅방 다시 불러오기" }).props.onPress()
    );
    expect(rows().map(row => row.id)).toEqual(["16"]);
    expect(h.sockets[1].setRooms).toHaveBeenCalledWith(["16"]);
  } finally {
    await h.dispose();
  }
});

test("room sync keeps an unchanged list and still applies a sender change at the same revision", async () => {
  const message = { id: "51", senderId: "9", text: "인사", revision: 1, senderAvailable: true };
  const getChatRoom = jest.fn(async () => ({
    ...room(15),
    kind: "DIRECT",
    members: [{ id: "9", nickname: "이웃", available: true, lastReadMessageId: "50" }],
  }));
  const syncChatMessages = jest.fn(async ({ afterId }) => ({
    messages: afterId === "0" ? [message] : [],
    nextCursor: "51",
    hasMore: false,
  }));
  const h = await mount("src/screens/chat/ChatRoomScreen.js", { getChatRoom, syncChatMessages });
  try {
    const list = () => h.tree.root.findByType("FlatList").props.data;
    const first = list();
    await h.tick();
    await act(async () => h.sockets[0].onUpdate("15", { ...message }));
    expect(getChatRoom).toHaveBeenCalledTimes(3);
    expect(syncChatMessages).toHaveBeenCalledTimes(3);
    expect(list()).toBe(first);
    await act(async () => h.sockets[0].onUpdate("15", { ...message, senderAvailable: false }));
    expect(list()).not.toBe(first);
    expect(list()[0].senderAvailable).toBe(false);
    await act(async () => h.sockets[0].onUpdate("15", { ...message, id: "53" }));
    await act(async () => h.sockets[0].onUpdate("15", { ...message, id: "52" }));
    expect(list().map(row => row.id)).toEqual(["53", "52", "51"]);
  } finally {
    await h.dispose();
  }
});

test("group read receipts follow the last active recipient and disappear without recipients", async () => {
  const self = { id: "8", lastReadMessageId: "0" };
  const first = { id: "9", available: true, lastReadMessageId: "51" };
  const second = { id: "10", available: null, lastReadMessageId: "50" };
  let members = [self, first, second];
  const h = await mount("src/screens/chat/ChatRoomScreen.js", {
    getChatRoom: async () => ({ ...room(15), kind: "GROUP", members }),
    syncChatMessages: async ({ afterId }) => ({
      messages: afterId === "0" ? [{ id: "51", text: "안녕", senderId: "8", revision: 0 }] : [],
      nextCursor: "51",
      hasMore: false,
    }),
  });
  try {
    const isRead = () => h.tree.root.findByType("FlatList").props.data[0].isRead;
    expect(isRead()).toBe(false);
    members = [self, first, { ...second, available: false }];
    await h.tick();
    expect(isRead()).toBe(true);
    members = [self];
    await h.tick();
    expect(isRead()).toBe(false);
  } finally {
    await h.dispose();
  }
});

test("photo acknowledgement and deletion are merged once and an older live event cannot restore the image", async () => {
  const photo = {
    id: "42",
    chatRoomId: "15",
    kind: "PHOTO",
    senderId: "8",
    createdAt: new Date().toISOString(),
    revision: 1,
    photo: { deletedAt: null },
    text: "사진",
  };
  const send = jest.fn(async () => photo),
    remove = jest.fn(async () => ({
      ...photo,
      revision: 2,
      photo: { deletedAt: "2026-12-02T00:00:00Z" },
      text: "삭제된 사진",
    }));
  const h = await mount("src/screens/chat/ChatRoomScreen.js", {
    getChatRoom: async () => room(15),
    syncChatMessages: async () => ({ messages: [], nextCursor: "0", hasMore: false }),
    sendChatPhoto: send,
    deleteChatPhoto: remove,
  });
  try {
    const screen = () => h.tree.root.findByProps({ photoOwnerId: "8" });
    await act(async () =>
      expect(
        screen().props.onSendMessage({
          attachment: { uri: "file:///photo.jpg" },
          text: "",
          requestId: "request",
        })
      ).resolves.toBe(true)
    );
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ accessToken: "token" }));
    expect(h.tree.root.findByType("FlatList").props.data[0].from).toBe("user");
    await expect(
      screen().props.onSendMessage({ attachment: {}, text: "내용", requestId: "request" })
    ).rejects.toThrow(/별도/);
    await act(async () => screen().props.onDeletePhoto("42"));
    expect(remove).toHaveBeenCalledWith("15", "42", expect.any(AbortSignal), "token");
    await act(async () => h.sockets[0].onUpdate("15", photo));
    const latest = h.tree.root.findByType("FlatList").props.data[0];
    expect(latest.revision).toBe(2);
    expect(latest.photo.deletedAt).toBeTruthy();
  } finally {
    await h.dispose();
  }
});

test("the room refuses stale, foreign, edited and duplicate photo deletion requests", async () => {
  const fresh = {
    id: "50",
    chatRoomId: "15",
    kind: "PHOTO",
    senderId: "8",
    revision: 1,
    createdAt: new Date().toISOString(),
    photo: { deletedAt: null },
  };
  const deletion = pending();
  const remove = jest.fn((_, id) => (id === "50" ? deletion.promise : Promise.resolve(fresh)));
  const h = await mount("src/screens/chat/ChatRoomScreen.js", {
    getChatRoom: async () => room(15),
    syncChatMessages: async ({ afterId }) => ({
      messages:
        afterId === "0"
          ? [
              { ...fresh, id: "46", senderId: "9" },
              { ...fresh, id: "47", createdAt: new Date(Date.now() - 300000).toISOString() },
              { ...fresh, id: "48", kind: "TEXT", text: "텍스트" },
              { ...fresh, id: "49", photo: { deletedAt: "2026-12-02T00:00:00Z" } },
              fresh,
            ]
          : [],
      nextCursor: "50",
      hasMore: false,
    }),
    deleteChatPhoto: remove,
  });
  try {
    const destroy = id => h.tree.root.findByProps({ photoOwnerId: "8" }).props.onDeletePhoto(id);
    for (const id of ["45", "46", "47", "48", "49"]) expect(await destroy(id)).toBe(false);
    expect(remove).not.toHaveBeenCalled();
    const first = destroy("50");
    expect(await destroy("50")).toBe(false);
    expect(remove).toHaveBeenCalledTimes(1);
    await act(async () => {
      deletion.resolve({ ...fresh, revision: 2, photo: { deletedAt: new Date().toISOString() } });
      expect(await first).toBe(true);
    });
    expect(await destroy("50")).toBe(false);
  } finally {
    await h.dispose();
  }
});

test("a room waits for the session belonging to the displayed account", async () => {
  const getChatRoom = jest.fn(async () => room(15));
  const h = await mount("src/screens/chat/ChatRoomScreen.js", {
    getSession: async () => ({ accessToken: "other-account", identityRevision: 2 }),
    getChatRoom,
  });
  try {
    expect(getChatRoom).not.toHaveBeenCalled();
    expect(h.sockets).toHaveLength(0);
  } finally {
    await h.dispose();
  }
});

async function mount(
  file,
  api = {},
  props = {},
  params = { conversationId: "15" },
  platform = "ios",
  glassSupported = false
) {
  const makeUuid = jest.fn(() => "83ced5c2-1136-4638-9e07-fc72d3efc89f");
  let focused = true,
    currentParams = params,
    nextTimer = 0;
  const intervals = new Map(),
    appListeners = new Set();
  const sockets = [];
  const router = { push: jest.fn(), back: jest.fn() };
  const timing = jest.fn(() => ({ start: jest.fn() }));
  const load = createLoader(
    {
      "react-native": {
        AccessibilityInfo: {
          isReduceMotionEnabled: async () => false,
          addEventListener: () => ({ remove() {} }),
        },
        Animated: { View: "AnimatedView", Value: class {}, timing },
        Easing: { in: () => "ease-in", out: () => "ease-out", quad: "quad" },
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
            "Modal",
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
                    props.CellRendererComponent || React.Fragment,
                    props.CellRendererComponent ? { key: item.id, item } : { key: item.id },
                    props.renderItem({ item, index })
                  )
                )
              : props.ListEmptyComponent,
            props.ListFooterComponent
          ),
        StyleSheet: {
          create: styles => styles,
          absoluteFill: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 },
        },
        Platform: { OS: platform, select: values => values[platform] || values.default },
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
        useSafeAreaInsets: () => ({ top: 24, bottom: 34 }),
      },
      "expo-modules-core": { uuid: { v4: makeUuid } },
      "../services/requestId": { createRequestId: makeUuid },
      "../../services/api/chat/chatPhotoApi": {
        sendChatPhoto: api.sendChatPhoto,
        deleteChatPhoto: api.deleteChatPhoto,
        getChatPhoto: api.getChatPhoto,
      },
      "../../components/chat/ChatPhoto": { default: "ChatPhoto", __esModule: true },
      "../../components/chat/SharedPostCard": { default: "SharedPostCard", __esModule: true },
      "../../providers/CurrentUserProvider": {
        useCurrentUser: () => ({
          status: "authenticated",
          profile: { id: 8 },
          identityRevision: 1,
        }),
      },
      "expo-status-bar": { StatusBar: "StatusBar" },
      "@expo/vector-icons": { Ionicons: "Ionicons" },
      "expo-router": {
        useRouter: () => router,
        useLocalSearchParams: () => currentParams,
        useFocusEffect: callback =>
          // The harness explicitly rerenders when focus changes.
          // eslint-disable-next-line react-hooks/exhaustive-deps
          React.useEffect(() => (focused ? callback() : undefined), [callback, focused]),
      },
      "../../services/api/chat/chatApi": {
        fetchConversationPage: async options => {
          const content = await (api.fetchConversations ?? (async () => []))(options);
          return { content, page: options.page, size: 20, totalPages: 1, hasNext: false };
        },
        getChatApiConfigError: () => null,
        CHAT_MESSAGE_LIMIT: 1000,
        CHAT_LOOKUP_LIMIT: 100,
        CHAT_REFRESH_INTERVAL_MS: 10000,
        compareChatIds: (left, right) => Number(left) - Number(right),
        markChatRead: async () => {},
        lookupChatMessages: async () => [],
        ...api,
      },
      "../../services/session": {
        getAccessToken: async () => "token",
        getSession: api.getSession ?? (async () => ({ accessToken: "token", identityRevision: 1 })),
      },
      "@callstack/liquid-glass": {
        LiquidGlassView: "LiquidGlassView",
        isLiquidGlassSupported: glassSupported,
      },
      "../../services/api/chat/chatRealtime": {
        watchChatRooms(options) {
          const socket = { ...options, setRooms: jest.fn(), close: jest.fn() };
          sockets.push(socket);
          return socket;
        },
      },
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
    sockets,
    router,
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

async function showMessages(harness, ...ids) {
  const list = harness.tree.root.findByType("FlatList");
  const cells = list.findAllByType(list.props.CellRendererComponent);
  const viewableItems = list.props.data
    .filter(item => ids.includes(item.id))
    .map(item => ({ item, isViewable: true }));
  await act(async () => {
    cells.forEach((cell, index) =>
      cell.findAllByType("View")[0].props.onLayout({
        nativeEvent: { layout: { y: 65 + 42 * index, height: 42 } },
      })
    );
    list.props.onViewableItemsChanged({ viewableItems });
  });
}

test("the chat uses Seoul dates, per-message times and the actual member in a group", async () => {
  const sender = { senderId: "9", senderAvailable: true };
  const h = await mount("src/screens/chat/ChatRoomScreen.js", {
    getChatRoom: async () => ({
      ...room(15),
      kind: "GROUP",
      members: [
        { id: "8", nickname: "나", available: true },
        { id: "9", nickname: "별", avatarId: "heart", available: true },
        { id: "10", nickname: "별", avatarId: "star", available: true },
        { id: "11", nickname: "이전 이름", avatarId: "clover", available: false },
      ],
    }),
    syncChatMessages: async () => ({
      messages: [
        { id: "1", ...sender, text: "어제", createdAt: "2026-12-16T14:59:59.999999Z" },
        { id: "2", ...sender, kind: "PHOTO", text: "사진", createdAt: "2026-12-17T00:00:00" },
        { id: "3", ...sender, text: "자정 후", createdAt: "2026-12-16T07:01:00-08:00" },
        { id: "4", senderId: "8", text: "정오", createdAt: "2026-12-17T12:15:00+09:00" },
        {
          id: "5",
          senderId: "11",
          senderNickname: "이전 이름",
          senderAvatarId: "clover",
          text: "안녕",
          createdAt: "2026-12-17T13:41:00",
        },
        { id: "6", text: "기록", senderUsername: "private@example.invalid" },
      ],
      nextCursor: "6",
      hasMore: false,
    }),
  });
  try {
    const texts = () => h.tree.root.findAllByType("Text").map(node => node.props.children);
    const count = text => texts().filter(value => value === text).length;
    expect(count("2026년 12월 16일 수요일")).toBe(1);
    expect(count("2026년 12월 17일 목요일")).toBe(1);
    for (const label of ["오후 11:59", "오전 12:00", "오전 12:01", "오후 12:15", "오후 01:41"])
      expect(count(label)).toBe(1);
    expect(count("별 · 회원 번호 9")).toBe(2);
    expect(count("♥")).toBe(2);
    expect(count("탈퇴한 사용자")).toBe(1);
    const labels = h.tree.root
      .findAllByType("Pressable")
      .map(node => node.props.accessibilityLabel);
    expect([...texts(), ...labels].join(" ")).not.toMatch(/이전 이름|private@|opaque-|♣/);
    const avatars = h.tree.root.findAllByProps({
      accessibilityLabel: "별 · 회원 번호 9 프로필 사진",
    });
    await act(async () => avatars[0].props.onPress());
    expect(h.router.push).toHaveBeenCalledWith({
      pathname: "/features/public-profile",
      params: { userId: "9" },
    });
    const list = () => h.tree.root.findByType("FlatList");
    const input = () => h.tree.root.findByType("TextInput");
    await act(async () => input().props.onChangeText("작성 중"));
    await act(async () =>
      h.sockets[0].onUpdate("15", {
        id: "7",
        senderId: "10",
        senderAvatarId: "clover",
        text: "내일",
        createdAt: "2026-12-17T15:00:00Z",
      })
    );
    expect(count("2026년 12월 18일 금요일")).toBe(1);
    expect(count("♣")).toBe(1);
    expect(input().props.value).toBe("작성 중");
    expect(list().props.data.map(list().props.keyExtractor)).toEqual([
      "7",
      "6",
      "5",
      "4",
      "3",
      "2",
      "1",
    ]);
  } finally {
    await h.dispose();
  }
});

test("chat dates ignore invalid and absent times and respect the Seoul year boundary", () => {
  const { chatLabels } = createLoader()("src/services/chatLabels.js");
  for (const invalid of [null, "", "invalid", "2026-02-29T00:00:00", "2026-04-30T24:01:00"])
    expect(chatLabels(invalid)).toBeNull();
  const local = chatLabels("2027-01-01 00:00");
  expect(local).toEqual({
    date: "2027년 1월 1일 금요일",
    shortDate: "1월 1일",
    time: "오전 12:00",
  });
  expect(chatLabels("2026-12-31T15:00:00.000000001Z")).toEqual(local);
});

test.each(["DIRECT", "ERRAND", "LOST_ITEM"])(
  "%s chat header and received message identity navigate to the matching public profile",
  async kind => {
    const h = await mount("src/screens/chat/ChatRoomScreen.js", {
      getChatRoom: async () => ({
        ...room(15),
        kind,
        members: [
          { id: "8", nickname: "나", available: true },
          { id: "9", nickname: "친구", available: true },
        ],
      }),
      syncChatMessages: async () => ({
        messages: [
          { id: "42", text: "안녕", senderId: "9", senderNickname: "친구", senderAvailable: true },
          { id: "43", text: "이전 메시지", senderId: null, senderNickname: "발신자 정보 없음" },
          {
            id: "44",
            text: "탈퇴",
            senderId: "10",
            senderNickname: "탈퇴한 사용자",
            senderAvailable: false,
          },
        ],
        nextCursor: "44",
        hasMore: false,
      }),
    });
    const action = accessibilityLabel => h.tree.root.findByProps({ accessibilityLabel });
    try {
      expect(action("상대방 프로필").props.disabled).toBe(false);
      for (const label of ["상대방 프로필", "친구 프로필 사진", "친구 프로필"]) {
        await act(async () => action(label).props.onPress());
        expect(h.router.push).toHaveBeenLastCalledWith({
          pathname: "/features/public-profile",
          params: { userId: "9" },
        });
      }
      expect(action("발신자 정보 없음 프로필").props.disabled).toBe(true);
      expect(action("탈퇴한 사용자 프로필").props.disabled).toBe(true);
    } finally {
      await h.dispose();
    }
  }
);

test("group chat header cannot navigate to an arbitrary participant", async () => {
  const h = await mount("src/screens/chat/ChatRoomScreen.js", {
    getChatRoom: async () => ({
      ...room(15),
      kind: "GROUP",
      members: [{ id: "9", nickname: "친구", available: true }],
    }),
    syncChatMessages: async () => ({ messages: [], nextCursor: "0", hasMore: false }),
  });
  try {
    expect(h.tree.root.findByProps({ accessibilityLabel: "상대방 프로필" }).props.disabled).toBe(
      true
    );
    expect(h.router.push).not.toHaveBeenCalled();
  } finally {
    await h.dispose();
  }
});

test("an incoming row behind the composer does not advance visibility until it scrolls clear", async () => {
  const report = jest.fn();
  const message = { id: "42", text: "읽을 메시지", from: "partner" };
  const h = await mount(
    "src/screens/chat/ChatScreen.js",
    {},
    { initialMessages: [message], onViewableItemsChanged: report }
  );
  try {
    const list = h.tree.root.findByType("FlatList");
    await act(async () => list.props.onScroll({ nativeEvent: { contentOffset: { y: 42 } } }));
    await showMessages(h, "42");
    expect(report).not.toHaveBeenCalled();
    await act(async () => list.props.onScroll({ nativeEvent: { contentOffset: { y: 0 } } }));
    expect(report).toHaveBeenCalledWith({
      viewableItems: [{ item: message, isViewable: true }],
    });
  } finally {
    await h.dispose();
  }
});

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

test("chat_header_opens_notification_inbox_and_toggles_room_settings", async () => {
  const h = await mount("src/screens/chat/ConversationListScreen.js", {
    fetchConversations: async () => [room(15), room(16)],
  });
  try {
    await act(async () => h.tree.root.findByProps({ accessibilityLabel: "알림" }).props.onPress());
    expect(h.router.push).toHaveBeenCalledWith("/features/mypage/notification-inbox");
    h.router.push.mockClear();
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

test("room events refresh the authoritative list and the socket closes offscreen", async () => {
  let response = [room(15), room(16)];
  const fetchConversations = jest.fn(async () => response);
  const h = await mount("src/screens/chat/ConversationListScreen.js", { fetchConversations });
  try {
    expect(h.tree.root.findByType("FlatList").props.data.map(item => item.id)).toEqual([
      "15",
      "16",
    ]);
    response = [room(16)];
    expect(h.sockets[0].setRooms).toHaveBeenLastCalledWith(["15", "16"]);
    expect(h.intervals.size).toBe(1);
    await act(async () => h.sockets[0].onUpdate("16"));
    expect(h.tree.root.findByType("FlatList").props.data.map(item => item.id)).toEqual(["16"]);
    await h.state("background");
    expect(h.sockets[0].close).toHaveBeenCalledTimes(1);
    expect(h.intervals.size).toBe(0);
    await h.state("active");
    expect(h.sockets).toHaveLength(2);
    await h.focus(false);
    expect(h.sockets[1].close).toHaveBeenCalledTimes(1);
    const calls = fetchConversations.mock.calls.length;
    await act(async () => h.sockets[1].onUpdate("16"));
    expect(fetchConversations).toHaveBeenCalledTimes(calls);
  } finally {
    await h.dispose();
  }
});

async function withRoomUpdates(api, check) {
  jest.useFakeTimers({ doNotFake: ["nextTick", "setImmediate", "queueMicrotask"] });
  let h;
  try {
    h = await mount("src/screens/chat/ConversationListScreen.js", api);
    await check({
      ...h,
      list: () => h.tree.root.findByType("FlatList").props,
      update: () => act(async () => h.sockets[0].onUpdate("15")),
      advance: ms => act(async () => jest.advanceTimersByTimeAsync(ms)),
    });
  } finally {
    await h?.dispose();
    jest.useRealTimers();
  }
}

test("the first room change is immediate and a burst keeps the latest server preview", async () => {
  let version = 0;
  const fetchConversations = jest.fn(async () => [
    { ...room(15), lastMessage: `새 소식 ${version}` },
  ]);
  await withRoomUpdates({ fetchConversations }, async ({ list, update, advance }) => {
    version++;
    await update();
    expect(list().data[0].lastMessage).toBe("새 소식 1");
    for (let i = 0; i < 14; i++) {
      await advance(10);
      version++;
      await update();
    }
    expect(fetchConversations).toHaveBeenCalledTimes(2);
    await advance(10);
    expect(list().data[0].lastMessage).toBe("새 소식 15");
    await advance(500);
    expect(fetchConversations).toHaveBeenCalledTimes(3);
  });
});

test.each(["manual", "poll", "reconnect"])(
  "a full %s refresh covers the pending room updates without an extra request",
  async mode => {
    const fetchConversations = jest.fn(async () => [room(15)]);
    await withRoomUpdates({ fetchConversations }, async h => {
      await h.update();
      await h.update();
      if (mode === "manual") await act(async () => h.list().onRefresh());
      else if (mode === "poll") await h.tick();
      else await act(async () => h.sockets[0].onReady());
      expect(fetchConversations).toHaveBeenCalledTimes(3);
      await h.advance(500);
      expect(fetchConversations).toHaveBeenCalledTimes(3);
    });
  }
);

test("a slow room read finishes before exactly one queued update", async () => {
  const slow = pending();
  const fetchConversations = jest
    .fn()
    .mockResolvedValueOnce([room(15)])
    .mockReturnValueOnce(slow.promise)
    .mockResolvedValue([{ ...room(15), unread: true }]);
  await withRoomUpdates({ fetchConversations }, async h => {
    await act(async () => {
      void h.sockets[0].onUpdate("15");
    });
    await h.update();
    await h.advance(500);
    await h.update();
    expect(fetchConversations).toHaveBeenCalledTimes(2);
    await act(async () => slow.resolve([room(15)]));
    expect(h.list().data[0].unread).toBe(true);
    await h.advance(500);
    expect(fetchConversations).toHaveBeenCalledTimes(3);
  });
});

test("appending a page keeps the queued update for the already visible rooms", async () => {
  const pages = jest.fn(async ({ page }) => ({
    content: [room(15 + page)],
    page,
    hasNext: page === 0,
  }));
  await withRoomUpdates({ fetchConversationPage: pages }, async h => {
    await h.update();
    await h.update();
    await act(async () =>
      h.tree.root.findByProps({ accessibilityLabel: "대화 더 불러오기" }).props.onPress()
    );
    await h.advance(300);
    expect(pages.mock.calls.map(([args]) => args.page)).toEqual([0, 0, 1, 0, 1]);
    expect(h.list().data.map(item => item.id)).toEqual(["15", "16"]);
  });
});

test("a scheduled room read never follows the user to a new foreground session", async () => {
  const fetchConversations = jest.fn(async () => [room(15)]);
  await withRoomUpdates({ fetchConversations }, async h => {
    await h.update();
    await h.update();
    await h.state("background");
    await h.state("active");
    await h.update();
    await h.advance(300);
    expect(fetchConversations).toHaveBeenCalledTimes(3);
    expect(h.sockets[0].close).toHaveBeenCalledTimes(1);
    await act(async () => h.sockets[1].onUpdate("15"));
    expect(fetchConversations).toHaveBeenCalledTimes(4);
  });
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
    await act(async () =>
      h.tree.root.findByProps({ accessibilityLabel: "채팅방, 참여자 보기" }).props.onPress()
    );
    expect(h.router.push).toHaveBeenLastCalledWith({
      pathname: "/chat-members",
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

test("send failure stays visible during reconnect and its retry resends the same draft", async () => {
  const serverError = new Error("메시지 전송이 지연됐습니다.");
  const sent = { id: "42", text: "전송할 메시지", senderId: "8" };
  const createChatMessage = jest
    .fn()
    .mockRejectedValueOnce(serverError)
    .mockResolvedValueOnce(sent);
  const h = await mount("src/screens/chat/ChatRoomScreen.js", {
    getChatRoom: async () => room(15),
    syncChatMessages: async ({ afterId }) => ({
      messages: [],
      nextCursor: afterId,
      hasMore: false,
    }),
    createChatMessage,
  });
  const input = () => h.tree.root.findByProps({ accessibilityLabel: "메시지 입력" });
  try {
    await act(async () => h.sockets[0].onUnavailable());
    await act(async () => input().props.onChangeText(sent.text));
    await act(async () =>
      h.tree.root.findByProps({ accessibilityLabel: "메시지 보내기" }).props.onPress()
    );

    const alerts = () =>
      h.tree.root.findAllByType("Text").filter(node => node.props.accessibilityRole === "alert");
    expect(alerts().map(node => node.props.children)).toContain(serverError.message);
    expect(input().props.value).toBe(sent.text);
    await act(async () =>
      h.tree.root.findByProps({ accessibilityLabel: "메시지 전송 다시 시도" }).props.onPress()
    );
    expect(createChatMessage).toHaveBeenCalledTimes(2);
    expect(createChatMessage.mock.calls[1][0]).toEqual(createChatMessage.mock.calls[0][0]);
    expect(input().props.value).toBe("");
    expect(alerts().map(node => node.props.children)).not.toContain(serverError.message);
    expect(h.tree.root.findByType("FlatList").props.data[0].text).toBe(sent.text);
  } finally {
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

test("room_merges_sent_and_synced_messages_once_and_marks_only_visible_incoming_messages", async () => {
  const first = { id: "42", text: "받은 메시지", senderId: "9", senderNickname: "친구" };
  const sent = { id: "43", text: "보낸 메시지", senderId: "8" };
  let stored = false;
  const syncChatMessages = jest.fn(async ({ afterId }) => {
    if (afterId === "0") return { messages: [first], nextCursor: "42", hasMore: true };
    if (afterId === "42" && stored) return { messages: [sent], nextCursor: "43", hasMore: false };
    return { messages: [], nextCursor: afterId, hasMore: false };
  });
  let members = [{ id: 9, lastReadMessageId: 0 }];
  const markChatRead = jest.fn(async () => {});
  const createChatMessage = jest.fn(async () => {
    stored = true;
    return sent;
  });
  const h = await mount("src/screens/chat/ChatRoomScreen.js", {
    getChatRoom: async () => ({ ...room(15), members }),
    syncChatMessages,
    markChatRead,
    createChatMessage,
  });
  try {
    expect(syncChatMessages.mock.calls.map(([request]) => request.afterId)).toEqual(["0", "42"]);
    expect(markChatRead).not.toHaveBeenCalled();
    await showMessages(h, "42");
    expect(markChatRead).toHaveBeenCalledWith("15", "42", expect.any(AbortSignal), "token");
    const input = h.tree.root.findByProps({ accessibilityLabel: "메시지 입력" });
    await act(async () => input.props.onChangeText(sent.text));
    await act(async () =>
      h.tree.root.findByProps({ accessibilityLabel: "메시지 보내기" }).props.onPress()
    );
    expect(createChatMessage).toHaveBeenCalledWith({
      conversationId: "15",
      content: sent.text,
      requestId: h.makeUuid.mock.results[0].value,
      accessToken: "token",
      signal: expect.any(AbortSignal),
    });
    expect(input.props.value).toBe("");
    const messageList = () => h.tree.root.findByType("FlatList").props.data;
    expect(messageList().map(({ id, from }) => [id, from])).toEqual([
      ["43", "user"],
      ["42", "other"],
    ]);
    members = [{ id: 9, lastReadMessageId: 43 }];
    expect(h.sockets[0].batchReadReceipts).toBe(true);
    expect(h.sockets[0].setRooms).toHaveBeenLastCalledWith(["15"]);
    expect(h.intervals.size).toBe(1);
    await act(async () => h.sockets[0].onReady());
    await showMessages(h, "43");
    expect(messageList().map(message => message.id)).toEqual(["43", "42"]);
    expect(messageList()[0].isRead).toBe(true);
    expect(markChatRead).toHaveBeenCalledTimes(1);
  } finally {
    await h.dispose();
  }
});

test.each([
  ["ios", true, "padding"],
  ["ios", false, "padding"],
  ["android", true, "padding"],
  ["web", true, undefined],
])(
  "keyboard avoidance contains the composer and its correct backdrop on %s (glass support: %s)",
  async (platform, glassSupported, behavior) => {
    const h = await mount(
      "src/screens/chat/ChatScreen.js",
      {},
      { errorMessage: "연결 오류" },
      {},
      platform,
      glassSupported
    );
    try {
      const container = h.tree.root.findByType("KeyboardAvoidingView");
      expect(container.props.style.flex).toBe(1);
      expect(container.props.behavior).toBe(behavior);
      expect(container.props.keyboardVerticalOffset).toBe(24);
      const header = container.findByProps({ accessibilityLabel: "뒤로 가기" }).parent;
      expect(header.props.style).toMatchObject({ height: 72, paddingTop: 13 });
      const list = container.findByType("FlatList");
      const listPadding = () => Object.assign({}, ...list.props.contentContainerStyle);
      expect(list.props.inverted).toBe(true);
      expect(listPadding()).toMatchObject({ paddingBottom: 72, paddingTop: 65 });
      expect(container.findByProps({ accessibilityRole: "alert" }).parent.props.style.top).toBe(74);
      const composer = container.findByProps({ accessibilityLabel: "메시지 입력" }).parent;
      const overlay = composer.parent;
      expect(overlay.props.pointerEvents).toBe("box-none");
      expect(Object.assign({}, ...overlay.props.style)).toMatchObject({
        position: "absolute",
        bottom: platform === "android" ? 0 : 34,
      });
      await act(async () => overlay.props.onLayout({ nativeEvent: { layout: { height: 105 } } }));
      expect(listPadding().paddingTop).toBe(105);
      const composerStyle = Object.assign({}, ...composer.props.style.filter(Boolean));
      const nativeGlass = platform === "ios" && glassSupported;
      expect(composerStyle.backgroundColor).toBeUndefined();
      expect(composer.findAllByProps({ intensity: 72 })).toHaveLength(0);
      const [rim] = composer
        .findAllByType("View")
        .filter(node => node.props.pointerEvents === "none");
      expect(rim.props.style).toMatchObject({ position: "absolute", borderWidth: 1 });
      expect(rim.props.style.backgroundColor).toBeUndefined();
      if (nativeGlass) {
        expect(composer.findByType("LiquidGlassView").props).toMatchObject({
          effect: "clear",
          pointerEvents: "none",
          accessible: false,
          style: expect.arrayContaining([expect.objectContaining({ opacity: 0.15 })]),
        });
      } else {
        expect(composer.findAllByType("LiquidGlassView")).toHaveLength(0);
      }
      if (platform === "ios") {
        expect(composerStyle.shadowOpacity).toBeUndefined();
        if (!nativeGlass) expect(composerStyle.boxShadow).toEqual(expect.any(String));
      }
    } finally {
      await h.dispose();
    }
  }
);

test("live messages display immediately and do not advance the REST catch-up cursor", async () => {
  const inFlight = pending();
  const markChatRead = jest.fn(async () => {});
  const syncChatMessages = jest.fn(async ({ afterId }) => ({
    messages: [],
    nextCursor: afterId,
    hasMore: false,
  }));
  const h = await mount("src/screens/chat/ChatRoomScreen.js", {
    getChatRoom: async () => room(15),
    syncChatMessages,
    markChatRead,
  });
  try {
    const latest = { id: "43", text: "실시간", senderId: "9", revision: 1 };
    syncChatMessages.mockReturnValueOnce(inFlight.promise);
    await act(async () => {
      void h.sockets[0].onUpdate("15", latest);
    });
    expect(h.tree.root.findByType("FlatList").props.data[0].text).toBe("실시간");
    await showMessages(h, "43");
    expect(markChatRead).not.toHaveBeenCalled();
    syncChatMessages.mockResolvedValueOnce({
      messages: [
        { id: "42", text: "누락분", senderId: "9", revision: 0 },
        { ...latest, text: "이전 상태", revision: 0 },
      ],
      nextCursor: "43",
      hasMore: false,
    });
    await act(async () => h.sockets[0].onReady());
    await act(async () => inFlight.resolve({ messages: [], nextCursor: "0", hasMore: false }));
    expect(syncChatMessages).toHaveBeenCalledTimes(3);
    expect(syncChatMessages.mock.lastCall[0].afterId).toBe("0");
    expect(markChatRead).toHaveBeenCalledWith("15", "43", expect.any(AbortSignal), "token");
    expect(h.tree.root.findByType("FlatList").props.data.map(message => message.text)).toEqual([
      "실시간",
      "누락분",
    ]);
  } finally {
    await h.dispose();
  }
});

const range = (first, last) =>
  Array.from({ length: last - first + 1 }, (_, i) => ({
    id: String(first + i),
    text: "대화 " + (first + i),
    senderId: "9",
    revision: 1,
  }));

async function openHistory(api = {}) {
  const syncChatMessages = jest.fn(async ({ afterId }) =>
    afterId === "0"
      ? { messages: range(1, 3), nextCursor: "3", hasMore: true }
      : { messages: [], nextCursor: afterId, hasMore: false }
  );
  const fetchChatHistoryPage = jest.fn(async ({ beforeId }) => {
    if (!beforeId) return range(6, 8);
    return beforeId === "6" ? range(3, 5) : range(1, 2);
  });
  const markChatRead = jest.fn(async () => {});
  const h = await mount("src/screens/chat/ChatRoomScreen.js", {
    CHAT_HISTORY_PAGE_SIZE: 3,
    getChatRoom: async () => room(15),
    syncChatMessages,
    fetchChatHistoryPage,
    markChatRead,
    ...api,
  });
  const list = () => h.tree.root.findByType("FlatList").props;
  const ids = () =>
    list()
      .data.map(m => m.id)
      .join(",");
  return { ...h, list, ids, syncChatMessages, fetchChatHistoryPage, markChatRead };
}

test("long rooms open at the latest page, walk back once per page and keep the forward cursor", async () => {
  const h = await openHistory();
  try {
    expect(h.ids()).toBe("8,7,6");
    expect(h.fetchChatHistoryPage).toHaveBeenCalledWith(
      expect.objectContaining({
        conversationId: "15",
        accessToken: "token",
        signal: expect.any(AbortSignal),
      })
    );
    expect(h.markChatRead).not.toHaveBeenCalled();
    const input = h.tree.root.findByProps({ accessibilityLabel: "메시지 입력" });
    await act(async () => input.props.onChangeText("작성 중"));
    const more = h.list().onEndReached;
    await act(async () => {
      more();
      more();
    });
    expect(h.ids()).toBe("8,7,6,5,4,3");
    await act(async () => h.list().onEndReached());
    expect(h.ids()).toBe("8,7,6,5,4,3,2,1");
    expect(h.fetchChatHistoryPage.mock.calls.map(([q]) => q.beforeId)).toEqual([
      undefined,
      "6",
      "3",
    ]);
    expect(h.list().onEndReached).toBeUndefined();
    expect(input.props.value).toBe("작성 중");
    expect(h.markChatRead).not.toHaveBeenCalled();
    await showMessages(h, "8");
    expect(h.syncChatMessages).toHaveBeenCalledTimes(1);
    expect(h.markChatRead).toHaveBeenCalledWith("15", "8", expect.any(AbortSignal), "token");
    await h.tick();
    expect(h.syncChatMessages.mock.lastCall[0].afterId).toBe("8");
  } finally {
    await h.dispose();
  }
});

test("overlapping first and last pages are combined without a duplicate or previous-page request", async () => {
  const h = await openHistory({ fetchChatHistoryPage: async () => range(3, 5) });
  try {
    expect(h.ids()).toBe("5,4,3,2,1");
    expect(h.list().onEndReached).toBeUndefined();
    await h.tick();
    expect(h.syncChatMessages.mock.lastCall[0].afterId).toBe("5");
  } finally {
    await h.dispose();
  }
});

test("a full final history page stops at the first confirmed ID without an empty fetch", async () => {
  const fetchChatHistoryPage = jest.fn(async ({ beforeId }) =>
    beforeId ? range(1, 3) : range(4, 6)
  );
  const h = await openHistory({ fetchChatHistoryPage });
  try {
    await act(async () => h.list().onEndReached());
    expect(h.ids()).toBe("6,5,4,3,2,1");
    expect(h.list().onEndReached).toBeUndefined();
    expect(fetchChatHistoryPage).toHaveBeenCalledTimes(2);
  } finally {
    await h.dispose();
  }
});

test("a photo event received before the tail cannot reappear via a reconnect lookup", async () => {
  const initial = pending();
  const lookupChatMessages = jest.fn(async () => []);
  const h = await openHistory({ fetchChatHistoryPage: () => initial.promise, lookupChatMessages });
  try {
    const photo = {
      id: "1",
      senderId: "9",
      kind: "PHOTO",
      revision: 2,
      photo: { deletedAt: "2026-12-12T10:00:00Z" },
      text: "삭제된 사진",
    };
    await act(async () => h.sockets[0].onUpdate("15", photo));
    await act(async () => initial.resolve(range(6, 8)));
    expect(h.ids()).toBe("8,7,6");
    await act(async () => h.sockets[0].onReady());
    expect(lookupChatMessages).not.toHaveBeenCalled();
  } finally {
    await h.dispose();
  }
});

test("a different identity cannot request the previous account's older history", async () => {
  const getSession = jest.fn(async () => ({ accessToken: "token", identityRevision: 1 }));
  const h = await openHistory({ getSession });
  try {
    getSession.mockResolvedValue({ accessToken: "next", identityRevision: 2 });
    await act(async () => h.list().onEndReached());
    expect(h.fetchChatHistoryPage).toHaveBeenCalledTimes(1);
    expect(h.ids()).toBe("");
    expect(h.sockets[0].close).toHaveBeenCalledTimes(1);
  } finally {
    await h.dispose();
  }
});

test("history failure keeps the draft and retries the same boundary, denial removes the room", async () => {
  const h = await openHistory();
  try {
    const input = h.tree.root.findByProps({ accessibilityLabel: "메시지 입력" });
    await act(async () => input.props.onChangeText("임시 글"));
    h.fetchChatHistoryPage.mockRejectedValueOnce(new Error("offline"));
    await act(async () => h.list().onEndReached());
    expect(h.ids()).toBe("8,7,6");
    expect(input.props.value).toBe("임시 글");
    expect(h.list().onEndReached).toBeUndefined();
    const retry = h.tree.root.findByProps({ accessibilityLabel: "이전 메시지 다시 불러오기" });
    await act(async () => retry.props.onPress());
    expect(h.ids()).toBe("8,7,6,5,4,3");
    expect(h.fetchChatHistoryPage.mock.calls.map(([q]) => q.beforeId)).toEqual([
      undefined,
      "6",
      "6",
    ]);
    h.fetchChatHistoryPage.mockRejectedValueOnce(
      Object.assign(new Error("권한 없음"), { status: 403 })
    );
    await act(async () => h.list().onEndReached());
    expect(h.ids()).toBe("");
    expect(h.list().onEndReached).toBeUndefined();
    expect(h.sockets[0].close).toHaveBeenCalledTimes(1);
  } finally {
    await h.dispose();
  }
});

test("a live change to a hidden photo cannot insert an isolated row or undo its deletion", async () => {
  const h = await openHistory();
  try {
    const old = {
      id: "5",
      senderId: "9",
      kind: "PHOTO",
      revision: 1,
      photo: { url: "old" },
      text: "사진",
    };
    const deleted = {
      ...old,
      revision: 2,
      text: "삭제된 사진",
      photo: { deletedAt: "2026-12-12T10:00:00Z" },
    };
    const result = pending();
    h.fetchChatHistoryPage.mockReturnValueOnce(result.promise);
    await act(async () => {
      void h.list().onEndReached();
    });
    await act(async () => h.sockets[0].onUpdate("15", deleted));
    await act(async () => h.sockets[0].onUpdate("15", old));
    expect(h.ids()).toBe("8,7,6");
    await act(async () => h.sockets[0].onUpdate("15", range(9, 9)[0]));
    expect(h.ids()).toBe("9,8,7,6");
    await act(async () => result.resolve([...range(3, 4), old]));
    expect(h.ids()).toBe("9,8,7,6,5,4,3");
    expect(h.list().data.find(m => m.id === "5")).toMatchObject({
      revision: 2,
      text: "삭제된 사진",
    });
    expect(h.syncChatMessages.mock.lastCall[0].afterId).toBe("8");
  } finally {
    await h.dispose();
  }
});

test("a history page completed after blur is discarded and may be retried on focus", async () => {
  const h = await openHistory();
  try {
    const result = pending();
    h.fetchChatHistoryPage.mockReturnValueOnce(result.promise);
    await act(async () => {
      void h.list().onEndReached();
    });
    const signal = h.fetchChatHistoryPage.mock.lastCall[0].signal;
    await h.focus(false);
    expect(signal.aborted).toBe(true);
    await act(async () => result.resolve(range(3, 5)));
    expect(h.ids()).toBe("8,7,6");
    await h.focus(true);
    await act(async () => h.list().onEndReached());
    expect(h.ids()).toBe("8,7,6,5,4,3");
  } finally {
    await h.dispose();
  }
});

test("visible receipts coalesce behind an in-flight read without refetching the room or skipping a newer row", async () => {
  const first = pending();
  const getChatRoom = jest.fn(async () => room(15));
  const markChatRead = jest.fn(async () => {}).mockReturnValueOnce(first.promise);
  const h = await openHistory({ getChatRoom, markChatRead });
  try {
    await showMessages(h, "6");
    await showMessages(h, "7");
    await showMessages(h, "8");
    expect(markChatRead.mock.calls.map(([, id]) => id)).toEqual(["6"]);
    await act(async () => first.resolve());
    expect(markChatRead.mock.calls.map(([, id]) => id)).toEqual(["6", "8"]);
    expect(getChatRoom).toHaveBeenCalledTimes(1);
    expect(h.syncChatMessages).toHaveBeenCalledTimes(1);
    await act(async () => h.sockets[0].onReady());
    expect(h.syncChatMessages.mock.lastCall[0].afterId).toBe("8");
    expect(getChatRoom).toHaveBeenCalledTimes(2);
    expect(markChatRead).toHaveBeenCalledTimes(2);
  } finally {
    await h.dispose();
  }
});

test("a receipt rejected by the server clears the visible room and any queued read", async () => {
  const markChatRead = jest.fn(async () => {
    throw Object.assign(new Error("권한 없음"), { status: 403 });
  });
  const h = await openHistory({ markChatRead });
  try {
    await showMessages(h, "8");
    expect(h.ids()).toBe("");
    expect(markChatRead).toHaveBeenCalledTimes(1);
    expect(h.sockets[0].close).toHaveBeenCalledTimes(1);
    expect(h.tree.root.findByProps({ accessibilityLabel: "메시지 입력" }).props.editable).toBe(
      false
    );
  } finally {
    await h.dispose();
  }
});

test("foreground refresh discovers new rooms without socket events", async () => {
  const fetchConversations = jest.fn(async () => []);
  const h = await mount("src/screens/chat/ConversationListScreen.js", { fetchConversations });
  try {
    fetchConversations.mockResolvedValue([room(15)]);
    await h.tick();
    expect(h.tree.root.findByType("FlatList").props.data).toEqual([room(15)]);
    expect(h.sockets[0].setRooms).toHaveBeenLastCalledWith(["15"]);
  } finally {
    await h.dispose();
  }
});

test("foreground sync receives missing messages and reconciles photo revisions on reconnection", async () => {
  const photo = { id: "41", kind: "PHOTO", revision: 0, text: "사진", senderId: "9" };
  const incoming = { id: "42", text: "연결이 끊긴 동안 받은 메시지", senderId: "9" };
  const lookupChatMessages = jest.fn(async () => [{ ...photo, revision: 1, text: "삭제된 사진" }]);
  const syncChatMessages = jest.fn(async ({ afterId }) =>
    afterId === "0"
      ? { messages: [photo], nextCursor: "41", hasMore: false }
      : { messages: [], nextCursor: afterId, hasMore: false }
  );
  const markChatRead = jest.fn(async () => {});
  const h = await mount("src/screens/chat/ChatRoomScreen.js", {
    getChatRoom: async () => room(15),
    syncChatMessages,
    lookupChatMessages,
    markChatRead,
  });
  try {
    await act(async () => h.sockets[0].onUnavailable());
    syncChatMessages.mockResolvedValueOnce({
      messages: [incoming],
      nextCursor: "42",
      hasMore: false,
    });
    await h.tick();
    expect(markChatRead).not.toHaveBeenCalled();
    expect(lookupChatMessages).toHaveBeenCalledTimes(1);
    expect(h.tree.root.findByType("FlatList").props.data.at(-1).text).toBe("삭제된 사진");
    await act(async () => h.sockets[0].onReady());
    expect(lookupChatMessages).toHaveBeenCalledWith("15", ["41"], expect.any(AbortSignal), "token");
    expect(syncChatMessages.mock.lastCall[0].afterId).toBe("42");
    expect(h.tree.root.findByType("FlatList").props.data.map(item => item.text)).toEqual([
      incoming.text,
      "삭제된 사진",
    ]);
  } finally {
    await h.dispose();
  }
});

test("read receipts skip offscreen and background messages and retry only the last visible position", async () => {
  const markChatRead = jest
    .fn()
    .mockRejectedValueOnce(new Error("읽음 저장 실패"))
    .mockResolvedValue(undefined);
  const h = await mount("src/screens/chat/ChatRoomScreen.js", {
    getChatRoom: async () => room(15),
    syncChatMessages: async ({ afterId }) =>
      afterId === "0"
        ? {
            messages: ["41", "42"].map(id => ({ id, text: id, senderId: "9" })),
            nextCursor: "42",
            hasMore: false,
          }
        : { messages: [], nextCursor: afterId, hasMore: false },
    markChatRead,
  });
  try {
    expect(markChatRead).not.toHaveBeenCalled();
    await showMessages(h, "41");
    expect(markChatRead.mock.calls.map(([, id]) => id)).toEqual(["41"]);
    await h.state("background");
    await showMessages(h, "42");
    await h.state("active");
    expect(markChatRead.mock.calls.map(([, id]) => id)).toEqual(["41", "41"]);
    await showMessages(h, "42");
    await showMessages(h, "41");
    expect(markChatRead.mock.calls.map(([, id]) => id)).toEqual(["41", "41", "42"]);
  } finally {
    await h.dispose();
  }
});

test("membership denial clears history, disables sending and rejects delayed sends", async () => {
  const getChatRoom = jest.fn(async () => room(15));
  const send = pending();
  const createChatMessage = jest.fn(() => send.promise);
  const h = await mount("src/screens/chat/ChatRoomScreen.js", {
    getChatRoom,
    createChatMessage,
    syncChatMessages: async ({ afterId }) => ({
      messages: afterId === "0" ? [{ id: "42", text: "이전 대화", senderId: "9" }] : [],
      nextCursor: "42",
      hasMore: false,
    }),
  });
  try {
    const input = () => h.tree.root.findByProps({ accessibilityLabel: "메시지 입력" });
    await act(async () => input().props.onChangeText("보내는 중"));
    let sending;
    await act(async () => {
      sending = h.tree.root.findByProps({ accessibilityLabel: "메시지 보내기" }).props.onPress();
    });
    expect(createChatMessage).toHaveBeenCalledTimes(1);
    getChatRoom.mockRejectedValueOnce(
      Object.assign(new Error("접근할 수 없어요"), { status: 403 })
    );
    await act(async () => h.sockets[0].onReady());
    await act(async () => {
      send.resolve({ id: "43", text: "보내는 중", senderId: "8" });
      await sending;
    });
    expect(h.tree.root.findByType("FlatList").props.data).toHaveLength(0);
    expect(input().props.editable).toBe(false);
    expect(h.sockets[0].close).toHaveBeenCalledTimes(1);
  } finally {
    send.resolve();
    await h.dispose();
  }
});

test("the last read outgoing message keeps its receipt after a new unread send", async () => {
  const h = await mount(
    "src/screens/chat/ChatScreen.js",
    {},
    {
      initialMessages: [
        { id: "41", from: "user", text: "이전 발신", isRead: true },
        { id: "42", from: "user", text: "최근 발신", isRead: false },
      ],
    }
  );
  try {
    expect(
      h.tree.root.findAllByType("Text").filter(node => node.props.children === "읽음")
    ).toHaveLength(1);
  } finally {
    await h.dispose();
  }
});
