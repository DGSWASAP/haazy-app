const React = require("react");
const { create, act } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");
global.IS_REACT_ACT_ENVIRONMENT = true;

async function mount(props = {}) {
  let photo = null,
    sequence = 0,
    messages = props.initialMessages || [];
  const router = { push: jest.fn(), back: jest.fn() };
  const clear = jest.fn(() => {
    photo = null;
  });
  const load = createLoader({
    "react-native": {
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
      StyleSheet: { create: v => v },
      Platform: { OS: "web", select: v => v.web || v.default },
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
    "expo-modules-core": { uuid: { v4: () => `request-${++sequence}` } },
    "expo-status-bar": { StatusBar: "StatusBar" },
    "@expo/vector-icons": { Ionicons: "Ionicons" },
    "expo-blur": {},
    "expo-linear-gradient": {},
    "@react-native-masked-view/masked-view": {},
    "../../hooks/useChatPhoto": {
      default: () => ({ photo, clear, select: jest.fn(), picking: false, error: "" }),
      __esModule: true,
    },
    "../../components/chat/ChatPhoto": { default: "ChatPhoto", __esModule: true },
    "../../components/PrimaryButton": { PrimaryButton: "Button" },
  });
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
    tree = create(render());
  });
  return {
    tree,
    router,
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

test("message reporting preserves the exact target ID and photo deletion requires confirmation and server success", async () => {
  const remove = jest.fn().mockRejectedValueOnce(new Error("삭제 실패")).mockResolvedValue(true);
  const h = await mount({
    onDeletePhoto: remove,
    initialMessages: [
      { id: "9007199254740993", from: "other", text: "신고할 메시지", kind: "TEXT" },
      { id: "42", from: "user", kind: "PHOTO", photo: { deletedAt: null } },
      { id: "43", from: "user", kind: "PHOTO", photo: { deletedAt: "2026-12-03" } },
    ],
  });
  try {
    expect(
      h.tree.root.findByProps({ testID: "message-9007199254740993" }).props.accessibilityLabel
    ).toBe("상대방: 신고할 메시지");
    expect(h.tree.root.findByProps({ testID: "message-42" }).props.accessibilityLabel).toBe(
      "나: 사진"
    );
    expect(h.tree.root.findByProps({ testID: "message-43" }).props.accessibilityLabel).toBe(
      "나: 삭제된 사진"
    );
    await act(async () =>
      h.tree.root.findByProps({ testID: "message-9007199254740993" }).props.onPress()
    );
    await act(async () => h.tree.root.findByProps({ title: "메시지 신고" }).props.onPress());
    expect(h.router.push).toHaveBeenCalledWith({
      pathname: "/features/mypage/report",
      params: { targetType: "CHAT_MESSAGE", targetId: "9007199254740993" },
    });
    await act(async () => h.tree.root.findByProps({ testID: "message-42" }).props.onPress());
    await act(async () => h.tree.root.findByProps({ title: "사진 삭제" }).props.onPress());
    expect(remove).not.toHaveBeenCalled();
    await act(async () => h.tree.root.findByProps({ title: "사진 삭제 확인" }).props.onPress());
    expect(JSON.stringify(h.tree.toJSON())).toContain("삭제 실패");
    expect(h.tree.root.findByType("Modal").props.visible).toBe(true);
    await act(async () => h.tree.root.findByProps({ title: "사진 삭제 확인" }).props.onPress());
    expect(h.tree.root.findByType("Modal").props.visible).toBe(false);
  } finally {
    await h.close();
  }
});
