const React = require("react");
const { create, act } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");
global.IS_REACT_ACT_ENVIRONMENT = true;

async function mount(props = {}, platform = "web", metrics, globals = {}) {
  let photo = null,
    sequence = 0,
    messages = props.initialMessages || [];
  const router = { push: jest.fn(), back: jest.fn() };
  const saveChatPhoto = jest.fn().mockResolvedValue(undefined);
  const writeText = jest.fn().mockResolvedValue(undefined);
  const setStringAsync = jest.fn().mockResolvedValue(true);
  const requireOptionalNativeModule = jest.fn(() => ({}));
  const clear = jest.fn(() => {
    photo = null;
  });
  const timing = jest.fn(() => ({ start: jest.fn() }));
  const appState = { addEventListener: jest.fn(() => ({ remove: jest.fn() })) };
  const load = createLoader(
    {
      "react-native": {
        AppState: appState,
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
            "Modal",
            "KeyboardAvoidingView",
            "ScrollView",
          ].map(x => [x, x])
        ),
        ...(metrics && {
          Pressable: props => {
            if (props.testID?.startsWith("message-")) metrics.rows++;
            return React.createElement("Pressable", props);
          },
        }),
        StyleSheet: { create: v => v },
        BackHandler: { addEventListener: () => ({ remove() {} }) },
        Platform: { OS: platform, select: v => v[platform] || v.native || v.default },
        FlatList: p =>
          React.createElement(
            "FlatList",
            p,
            p.data.map((item, index) =>
              React.createElement(React.Fragment, { key: item.id }, p.renderItem({ item, index }))
            )
          ),
      },
      "react-native-safe-area-context": {
        SafeAreaView: "SafeAreaView",
        useSafeAreaInsets: () => ({ top: 0, bottom: 0 }),
      },
      "expo-router": { useRouter: () => router, useFocusEffect: cb => React.useEffect(cb, [cb]) },
      "expo-modules-core": {
        uuid: { v4: () => `request-${++sequence}` },
        requireOptionalNativeModule,
      },
      "expo-status-bar": { StatusBar: "StatusBar" },
      "@expo/vector-icons": { Ionicons: "Ionicons" },
      "expo-blur": {},
      "expo-clipboard": { setStringAsync },
      "expo-linear-gradient": {},
      "@react-native-masked-view/masked-view": {},
      "../../services/api/chat/chatPhotoSave": { saveChatPhoto },
      "../../hooks/useChatPhoto": {
        default: () => ({ photo, clear, select: jest.fn(), picking: false, error: "" }),
        __esModule: true,
      },
      "../../components/chat/ChatPhoto": { default: "ChatPhoto", __esModule: true },
      "../community/CommunityPhoto": { default: "CommunityPhoto", __esModule: true },
      "../errand/ErrandPhoto": { ErrandPhoto: "ErrandPhoto" },
      "../lostFound/LostPhoto": { default: "LostPhoto", __esModule: true },
      "../errand/useAuthorProfile": {
        useAuthorProfile: id => (id ? { nickname: "게시글 작성자" } : null),
      },
      "../../services/api/community/communityApi": {
        getPost: async id => ({
          id,
          title: "커뮤니티 제목",
          name: "에이셴",
          imageUrls: ["/cover"],
          likesCount: 10,
        }),
        listComments: async () => [{}, {}],
      },
      "../../services/api/errand/errandApi": {
        getErrand: async id => ({
          id,
          title: "심부름 제목",
          requesterId: 8,
          price: 10000,
          photos: [{ url: "/errand-cover" }],
        }),
        getErrandPhotos: post => post?.photos || [],
      },
      "../../services/api/lostFound/lostFoundApi": {
        getLostItem: async id => ({
          id,
          title: "물건 제목",
          authorId: 8,
          type: id === "12" ? "FOUND" : "LOST",
          photos: [{ id: "20" }],
        }),
      },
    },
    { navigator: { clipboard: { writeText } }, ...globals }
  );
  const Component = load("src/screens/chat/ChatScreen.js").default;
  let tree;
  const render = () =>
    React.createElement(Component, {
      conversationId: "15",
      photoOwnerId: "8",
      ...props,
      initialMessages: messages,
    });
  await act(async () => {
    tree = create(render(), {
      createNodeMock(node) {
        if (node.type === "SafeAreaView") return { measureInWindow: cb => cb(0, 60, 400, 720) };
        if (node.props.testID?.startsWith("message-"))
          return { measureInWindow: cb => cb(45, 650, 180, 42) };
        return null;
      },
    });
  });
  return {
    tree,
    appState,
    router,
    saveChatPhoto,
    timing,
    writeText,
    setStringAsync,
    requireOptionalNativeModule,
    clear,
    async photo(value) {
      photo = value;
      await act(async () => tree.update(render()));
    },
    async messages(value) {
      messages = value;
      await act(async () => tree.update(render()));
    },
    async close() {
      await act(async () => tree.unmount());
    },
  };
}

test.each(["web", "android"])(
  "검색 중 대화와 입력 글이 겹치지 않고 초안을 유지한다 (%s)",
  async platform => {
    const h = await mount(
      {
        initialMessages: [{ id: "41", from: "other", text: "이전 메시지", kind: "TEXT" }],
        onSendMessage: jest.fn(),
      },
      platform
    );
    try {
      const composer = () => h.tree.root.findByProps({ accessibilityLabel: "메시지 입력" });
      const button = accessibilityLabel => h.tree.root.findByProps({ accessibilityLabel }).props;
      const scroll = y =>
        act(async () =>
          h.tree.root.findByType("FlatList").props.onScroll({
            nativeEvent: { contentOffset: { y } },
          })
        );
      const backdrop = () =>
        Object.assign({}, ...composer().parent.parent.props.style).backgroundColor;
      await act(async () => composer().props.onChangeText("초안"));
      await act(async () => button("대화 내용 검색 열기").onPress());
      await act(async () => button("대화 내용 검색").onChangeText("이전"));
      await scroll(320);
      expect(backdrop()).toBeTruthy();
      expect(composer().props.value).toBe("초안");
      await h.messages([
        { id: "41", from: "other", text: "이전 메시지", kind: "TEXT" },
        { id: "42", from: "other", text: "새 메시지", kind: "TEXT" },
      ]);
      await act(async () => button("대화 검색 닫기").onPress());
      expect(button("새 메시지 보기")).toBeTruthy();
      await scroll(0);
      expect(backdrop()).toBeUndefined();
      expect(composer().props.value).toBe("초안");
      expect(h.tree.root.findAllByProps({ accessibilityLabel: "대화 내용 검색" })).toHaveLength(0);
    } finally {
      await h.close();
    }
  }
);

test("photos send alone, failed sends keep the asset and UUID, and the text stays for a separate send", async () => {
  const send = jest.fn().mockRejectedValueOnce(new Error("전송 실패")).mockResolvedValue(true);
  const h = await mount({ onSendMessage: send });
  try {
    await act(async () => h.tree.root.findByType("TextInput").props.onChangeText("따로 보낼 글"));
    const asset = { uri: "blob:photo", file: {}, fileSize: 4, width: 10, height: 10 };
    await h.photo(asset);
    const press = () =>
      h.tree.root.findByProps({ accessibilityLabel: "메시지 보내기" }).props.onPress();
    await act(async () => {
      press();
      press();
    });
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][0].text).toBe("");
    expect(send.mock.calls[0][0].attachment).toBe(asset);
    expect(h.clear).not.toHaveBeenCalled();
    await act(async () => press());
    expect(send.mock.calls[1][0].requestId).toBe(send.mock.calls[0][0].requestId);
    expect(send).toHaveBeenCalledTimes(2);
    expect(h.tree.root.findByType("TextInput").props.value).toBe("따로 보낼 글");
    await act(async () => press());
    expect(send.mock.calls[2][0]).toMatchObject({ text: "따로 보낼 글", attachment: null });
    expect(h.tree.root.findByType("TextInput").props.value).toBe("");
  } finally {
    await h.close();
  }
});

test("shared cards display board-specific details, open the post, and leave other links as text", async () => {
  const shared = [
    ["/features/lost-found/detail", "/features/lost-found/detail", "id", "11"],
    ["/features/lost-found/detail", "/features/lost-found/detail", "id", "12"],
    ["/features/errand-detail", "/features/(tabs)/errand-detail", "id"],
    ["/features/home/Home", "/features/(tabs)/home/Home", "postId"],
  ];
  const postId = "9007199254740993";
  const messages = shared.map(([path, , param, id = postId], index) => ({
    id: String(index + 1),
    from: "other",
    kind: "TEXT",
    text: `게시글 제목\nhaazyrn://${path}?${param}=${id}`,
  }));
  const invalid = [
    "게시글\nhttps://example.com/features/lost-found/detail?id=3",
    "게시글\nhaazyrn:///features/lost-found/detail?id=3&extra=1",
    "게시글\nhaazyrn:///chat?conversationId=3",
  ];
  messages.push(
    ...invalid.map((text, index) => ({
      id: String(index + shared.length + 1),
      from: "other",
      kind: "TEXT",
      text,
    }))
  );
  const h = await mount({ initialMessages: messages });
  try {
    const bubble = id => h.tree.root.findByProps({ testID: `message-${id}` });
    shared.forEach(([, pathname, param, id = postId], index) => {
      expect(bubble(index + 1).props.accessibilityHint).toBe("게시글 보기");
      bubble(index + 1).props.onPress();
      expect(h.router.push).toHaveBeenNthCalledWith(index + 1, {
        pathname,
        params: { [param]: id },
      });
    });
    invalid.forEach((text, index) => {
      const { onPress, accessibilityLabel } = bubble(index + shared.length + 1).props;
      expect(onPress).toBeUndefined();
      expect(accessibilityLabel).toContain(text);
    });
    const textIn = id =>
      bubble(id)
        .findAllByType("Text")
        .map(node => node.props.children);
    expect(textIn(1)).toEqual(expect.arrayContaining(["물건 제목", "게시글 작성자", "분실물"]));
    expect(textIn(2)).toContain("습득물");
    expect(textIn(3)).toEqual(expect.arrayContaining(["심부름 제목", "10,000P"]));
    expect(textIn(4)).toEqual(expect.arrayContaining(["커뮤니티 제목", "에이셴", 10, 2]));
    expect(bubble(1).findByType("LostPhoto").props.photo.id).toBe("20");
    expect(bubble(3).findByType("ErrandPhoto").props.photo.url).toBe("/errand-cover");
    expect(bubble(4).findByType("CommunityPhoto").props.path).toBe("/cover");
  } finally {
    await h.close();
  }
});

test("long press opens the anchored icon menu; copy and report target the selected text", async () => {
  const h = await mount({
    initialMessages: [
      { id: "9007199254740993", from: "other", text: "신고할 메시지\n원문", kind: "TEXT" },
      { id: "41", from: "user", text: "내가 보낸 글", kind: "TEXT" },
    ],
  });
  const bubble = id => h.tree.root.findByProps({ testID: `message-${id}` }).props;
  const menu = () => h.tree.root.findAllByProps({ accessibilityRole: "menu" });
  try {
    const target = bubble("9007199254740993");
    const reportViewability = h.tree.root.findByType("FlatList").props.onViewableItemsChanged;
    expect(target.accessibilityLabel).toBe("상대방: 신고할 메시지\n원문");
    expect(target.delayLongPress).toBe(1100);
    await act(async () => target.onPress?.());
    expect(menu()).toHaveLength(0);
    await act(async () => target.onLongPress());
    expect(menu()).toHaveLength(1);
    expect(h.tree.root.findByType("FlatList").props.onViewableItemsChanged).toBe(reportViewability);
    expect(h.tree.root.findAllByType("Modal")).toHaveLength(0);
    await act(async () => menu()[0].props.onLayout({ nativeEvent: { layout: { height: 100 } } }));
    expect(menu()[0].props.style[1]).toMatchObject({ left: 45, top: 484, opacity: 1 });
    const action = label =>
      h.tree.root.findAllByType("Pressable").find(node => node.props.accessibilityLabel === label);
    expect(action("복사").findByType("Ionicons").props.name).toBe("copy-outline");
    expect(action("메시지 신고").findByType("Ionicons").props.name).toBe("flag-outline");
    await act(async () => action("복사").props.onPress());
    expect(h.writeText).toHaveBeenCalledWith("신고할 메시지\n원문");
    expect(menu()).toHaveLength(0);
    await act(async () => target.onLongPress());
    await act(async () => action("메시지 신고").props.onPress());
    expect(h.router.push).toHaveBeenCalledWith({
      pathname: "/features/mypage/report",
      params: { targetType: "CHAT_MESSAGE", targetId: "9007199254740993" },
    });
    await act(async () =>
      bubble("41").onAccessibilityAction({ nativeEvent: { actionName: "showMenu" } })
    );
    expect(action("메시지 신고")).toBeUndefined();
    expect(action("복사")).toBeDefined();
    await act(async () => action("메시지 메뉴 닫기").props.onPress());
    expect(menu()).toHaveLength(0);
  } finally {
    await h.close();
  }
});

test("a build without ExpoClipboard explains that an update is needed without attempting a copy", async () => {
  const h = await mount(
    { initialMessages: [{ id: "41", from: "user", text: "채팅 메시지", kind: "TEXT" }] },
    "android"
  );
  try {
    h.requireOptionalNativeModule.mockReturnValue(null);
    await act(async () => h.tree.root.findByProps({ testID: "message-41" }).props.onLongPress());
    await act(async () => h.tree.root.findByProps({ accessibilityLabel: "복사" }).props.onPress());
    expect(h.requireOptionalNativeModule).toHaveBeenCalledWith("ExpoClipboard");
    expect(h.setStringAsync).not.toHaveBeenCalled();
    expect(h.tree.root.findByProps({ accessibilityRole: "alert" }).props.children).toContain(
      "앱을 업데이트해주세요."
    );
  } finally {
    await h.close();
  }
});

test.each(["android", "ios"])(
  "%s chat copy retries until the clipboard accepts the original text",
  async platform => {
    const text = "채팅 메시지\n원문";
    const h = await mount(
      { initialMessages: [{ id: "41", from: "user", text, kind: "TEXT" }] },
      platform
    );
    const menu = () => h.tree.root.findAllByProps({ accessibilityRole: "menu" });
    const copy = () => h.tree.root.findByProps({ accessibilityLabel: "복사" }).props.onPress();
    try {
      h.setStringAsync.mockResolvedValueOnce(false);
      await act(async () => h.tree.root.findByProps({ testID: "message-41" }).props.onLongPress());
      await act(async () => copy());
      expect(h.setStringAsync).toHaveBeenLastCalledWith(text);
      expect(JSON.stringify(h.tree.toJSON())).toContain("메시지를 복사하지 못했습니다");
      expect(menu()).toHaveLength(1);
      await act(async () => copy());
      expect(menu()).toHaveLength(0);
    } finally {
      await h.close();
    }
  }
);

const ownPhoto = {
  id: "42",
  chatRoomId: "15",
  senderId: "8",
  from: "user",
  kind: "PHOTO",
  photo: { deletedAt: null },
};

test("only current, confirmed own photos in this room can show delete", async () => {
  const createdAt = new Date().toISOString();
  const messages = [
    { ...ownPhoto, createdAt, senderId: "9" },
    { ...ownPhoto, createdAt, chatRoomId: "16" },
    { ...ownPhoto, createdAt, senderId: null },
    { ...ownPhoto, createdAt: new Date(Date.now() - 300000).toISOString() },
    { ...ownPhoto, createdAt: new Date(Date.now() + 60000).toISOString() },
    { ...ownPhoto, createdAt: "2026-02-30T00:00" },
    { ...ownPhoto },
    { ...ownPhoto, createdAt, senderId: "9", from: "other" },
    { ...ownPhoto, createdAt, kind: "TEXT", text: "내 글" },
  ].map((message, index) => ({ ...message, id: String(index + 1) }));
  const remove = jest.fn();
  const h = await mount({ initialMessages: messages, onDeletePhoto: remove });
  try {
    const action = label =>
      h.tree.root.findAllByType("Pressable").find(node => node.props.accessibilityLabel === label);
    for (const message of messages) {
      await act(async () =>
        h.tree.root.findByProps({ testID: "message-" + message.id }).props.onLongPress()
      );
      expect(action("사진 삭제")).toBeUndefined();
      expect(action(message.kind === "PHOTO" ? "사진 저장하기" : "복사")).toBeDefined();
      if (message.from === "other") expect(action("메시지 신고")).toBeDefined();
      await act(async () => action("메시지 메뉴 닫기").props.onPress());
    }
    expect(remove).not.toHaveBeenCalled();
  } finally {
    await h.close();
  }
});

test.each(["timer", "resume", "confirm"])(
  "a photo confirmation expires at five minutes on %s",
  async trigger => {
    let now = Date.parse("2026-12-16T15:04:59.999Z");
    const clock = {
      Date: class extends Date {
        static now() {
          return now;
        }
      },
      setTimeout: jest.fn(),
      clearTimeout: jest.fn(),
    };
    const remove = jest.fn();
    const h = await mount(
      {
        initialMessages: [{ ...ownPhoto, createdAt: "2026-12-17T00:00:00.000000" }],
        onDeletePhoto: remove,
      },
      "android",
      null,
      clock
    );
    try {
      const action = label =>
        h.tree.root
          .findAllByType("Pressable")
          .find(node => node.props.accessibilityLabel === label);
      await act(async () => h.tree.root.findByProps({ testID: "message-42" }).props.onLongPress());
      await act(async () => action("사진 삭제").props.onPress());
      const confirm = action("사진 삭제 확인").props.onPress;
      expect(clock.setTimeout).toHaveBeenCalledWith(expect.any(Function), 1);
      now += 1;
      await act(async () => {
        if (trigger === "timer") clock.setTimeout.mock.calls.at(-1)[0]();
        if (trigger === "resume") h.appState.addEventListener.mock.calls.at(-1)[1]("active");
        if (trigger === "confirm") await confirm();
      });
      expect(action("사진 삭제 확인")).toBeUndefined();
      expect(action("사진 삭제")).toBeUndefined();
      expect(action("사진 저장하기")).toBeDefined();
      await act(async () => confirm());
      expect(remove).not.toHaveBeenCalled();
    } finally {
      await h.close();
    }
  }
);

test("the photo dropdown requires confirmation and server success to delete a live photo", async () => {
  const remove = jest.fn().mockRejectedValueOnce(new Error("삭제 실패")).mockResolvedValue(true);
  const h = await mount({
    onDeletePhoto: remove,
    initialMessages: [
      { ...ownPhoto, createdAt: new Date().toISOString() },
      { id: "43", from: "user", kind: "PHOTO", photo: { deletedAt: "2026-12-03" } },
    ],
  });
  try {
    const menu = () => h.tree.root.findAllByProps({ accessibilityRole: "menu" });
    const action = label =>
      h.tree.root.findAllByType("Pressable").find(node => node.props.accessibilityLabel === label);
    expect(h.tree.root.findByProps({ testID: "message-42" }).props.accessibilityLabel).toBe(
      "나: 사진"
    );
    const deleted = h.tree.root.findByProps({ testID: "message-43" }).props;
    expect(deleted.accessibilityLabel).toBe("나: 삭제된 사진");
    expect(deleted.onLongPress).toBeUndefined();
    await act(async () => h.tree.root.findByProps({ testID: "message-42" }).props.onLongPress());
    expect(action("복사")).toBeUndefined();
    await act(async () => action("사진 삭제").props.onPress());
    expect(remove).not.toHaveBeenCalled();
    await act(async () => action("사진 삭제 확인").props.onPress());
    expect(JSON.stringify(h.tree.toJSON())).toContain("삭제 실패");
    expect(menu()).toHaveLength(1);
    await act(async () => action("사진 삭제 확인").props.onPress());
    expect(remove).toHaveBeenLastCalledWith("42");
    expect(menu()).toHaveLength(0);
  } finally {
    await h.close();
  }
});

test("holding a message keeps its smaller scale until release and a photo tap opens the viewer", async () => {
  const h = await mount({
    initialMessages: [{ id: "42", from: "other", kind: "PHOTO", photo: {} }],
  });
  try {
    const bubble = h.tree.root.findByProps({ testID: "message-42" }).props;
    await act(async () => bubble.onPressIn());
    expect(h.timing.mock.calls.map(([, config]) => [config.toValue, config.easing])).toEqual([
      [0.94, "ease-in"],
    ]);
    await act(async () => bubble.onPressOut());
    expect(h.timing.mock.calls.at(-1)[1]).toMatchObject({ toValue: 1, easing: "ease-out" });
    await act(async () => bubble.onPress());
    const photo = h.tree.root.findByType("ChatPhoto");
    expect(photo.props.preview).toBe(true);
    await act(async () => photo.props.onClose());
    expect(h.tree.root.findByType("ChatPhoto").props.preview).toBe(false);
  } finally {
    await h.close();
  }
});

test("the smaller text window returns to the default once a photo can be scrolled back to", async () => {
  const first = { id: "1", from: "user", text: "안녕" };
  const h = await mount({ initialMessages: [first] });
  const windowSize = () => h.tree.root.findByType("FlatList").props.windowSize;
  try {
    expect(windowSize()).toBe(7);
    await h.messages([first, { id: "2", from: "other", kind: "PHOTO", photo: {} }]);
    expect(windowSize()).toBeUndefined();
    await h.messages([first, { id: "3", from: "user", attachment: { uri: "file:///photo.jpg" } }]);
    expect(windowSize()).toBeUndefined();
  } finally {
    await h.close();
  }
});

test("typing does not repeat message calculations or render visible bubbles", async () => {
  const counts = { copies: 0, readScans: 0, rows: 0 };
  const messages = Array.from({ length: 12 }, (_, index) => ({
    id: String(index + 1),
    from: "user",
    text: "메시지",
    get isRead() {
      counts.readScans++;
      return true;
    },
  }));
  messages[Symbol.iterator] = function () {
    counts.copies++;
    return Array.prototype[Symbol.iterator].call(this);
  };
  const h = await mount(
    { initialMessages: messages, onSendMessage: async () => true },
    "web",
    counts
  );
  try {
    // The accessibility motion preference resolves once after mounting the chat.
    expect(counts).toEqual({ copies: 1, readScans: 1, rows: 24 });
    Object.assign(counts, { copies: 0, readScans: 0, rows: 0 });
    for (const draft of ["a", "ab", "abc", "abcd"]) {
      await act(async () => h.tree.root.findByType("TextInput").props.onChangeText(draft));
    }
    expect(h.tree.root.findByType("TextInput").props.value).toBe("abcd");
    expect(counts).toEqual({ copies: 0, readScans: 0, rows: 0 });
    await h.messages([...messages, { id: "13", from: "user", text: "새 메시지", isRead: true }]);
    expect(h.tree.root.findByType("FlatList").props.data[0].id).toBe("13");
  } finally {
    await h.close();
  }
});

test("a long press saves the selected photo once and leaves deleted photos without a save action", async () => {
  const h = await mount({
    initialMessages: [
      { id: "42", from: "user", kind: "PHOTO", photo: {} },
      { id: "43", from: "other", kind: "PHOTO", photo: { deletedAt: "2026-12-07" } },
    ],
  });
  try {
    const message = id => h.tree.root.findByProps({ testID: `message-${id}` }).props;
    await act(async () => message("42").onLongPress());
    const save = h.tree.root.findByProps({ accessibilityLabel: "사진 저장하기" }).props.onPress;
    await act(async () => {
      await Promise.all([save(), save()]);
    });
    expect(h.saveChatPhoto).toHaveBeenCalledTimes(1);
    expect(h.saveChatPhoto).toHaveBeenCalledWith("15", "42", expect.any(AbortSignal));
    expect(h.tree.root.findAllByProps({ accessibilityRole: "menu" })).toHaveLength(0);
    await act(async () => message("43").onLongPress());
    expect(h.tree.root.findAllByProps({ accessibilityLabel: "사진 저장하기" })).toHaveLength(0);
  } finally {
    await h.close();
  }
});
