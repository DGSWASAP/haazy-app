const React = require("react");
const { create, act } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");
global.IS_REACT_ACT_ENVIRONMENT = true;

test("sharing selects rooms across pages, sends once per room, and retries only the failed room", async () => {
  const fetchConversationPage = jest.fn(async ({ page }) => ({
    page,
    content: page === 0 ? [{ id: "15", name: "첫 채팅방" }] : [{ id: "28", name: "다음 채팅방" }],
    hasNext: page === 0,
  }));
  const createChatMessage = jest
    .fn()
    .mockResolvedValueOnce({})
    .mockRejectedValueOnce(new Error("전송 실패"))
    .mockResolvedValue({});
  const firstRequestId = "d1345a94-623c-43a1-b712-5f1ddd640d7c";
  const secondRequestId = "3ca27666-dd7a-466a-a91f-270f3d61b9df";
  const randomUUID = jest
    .fn()
    .mockReturnValueOnce(firstRequestId)
    .mockReturnValueOnce(secondRequestId);
  const getSession = async () => ({ accessToken: "sender-token", identityRevision: 1 });
  const load = createLoader({
    "react-native": {
      View: "View",
      Text: "Text",
      Pressable: "Pressable",
      Modal: "Modal",
      ActivityIndicator: "ActivityIndicator",
      StyleSheet: { create: styles => styles },
      FlatList: props =>
        React.createElement(
          "FlatList",
          props,
          props.data.map(item =>
            React.createElement(React.Fragment, { key: item.id }, props.renderItem({ item }))
          ),
          props.ListFooterComponent
        ),
    },
    "react-native-safe-area-context": { SafeAreaView: "SafeAreaView" },
    "@expo/vector-icons": { Ionicons: "Ionicons" },
    "expo-linking": {},
    "expo-router": { useFocusEffect: effect => React.useEffect(effect, [effect]) },
    "expo-crypto": { randomUUID },
    "../providers/CurrentUserProvider": { useIdentityRevision: () => 1 },
    "../../providers/CurrentUserProvider": { useIdentityRevision: () => 1 },
    "../services/session": { getSession },
    "../../services/api/chat/chatApi": { fetchConversationPage, createChatMessage },
  });
  const Header = load("src/components/PostDetailHeader.js").default;
  const post = {
    path: "/features/(tabs)/home/Home",
    params: { postId: "12" },
    title: "게시글 제목",
  };
  let tree;
  await act(async () => {
    tree = create(React.createElement(Header, { post, homeLabel: "커뮤니티 홈" }));
  });
  const button = label => tree.root.findByProps({ accessibilityLabel: label }).props;
  const press = label => act(async () => button(label).onPress());
  try {
    await press("게시글 공유");
    await press("채팅으로 공유");
    expect(button("게시글 보내기").disabled).toBe(true);
    await press("첫 채팅방");
    await press("채팅방 더 보기");
    expect(fetchConversationPage.mock.calls.map(([options]) => options.page)).toEqual([0, 1]);
    await press("다음 채팅방");
    expect(button("첫 채팅방").accessibilityState.checked).toBe(true);
    expect(button("다음 채팅방").accessibilityState.checked).toBe(true);
    await press("다음 채팅방");
    expect(button("다음 채팅방").accessibilityState.checked).toBe(false);
    await press("다음 채팅방");
    expect(createChatMessage).not.toHaveBeenCalled();
    await act(async () => {
      const send = button("2개 채팅방에 보내기").onPress;
      send();
      send();
    });
    expect(createChatMessage).toHaveBeenCalledTimes(2);
    expect(button("첫 채팅방").disabled).toBe(true);
    expect(button("다음 채팅방").accessibilityState.checked).toBe(true);
    expect(tree.root.findByProps({ accessibilityRole: "alert" }).props.children).toContain(
      "1개 채팅방"
    );
    await press("1개 채팅방에 보내기");
    expect(randomUUID).toHaveBeenCalledTimes(2);
    expect(
      createChatMessage.mock.calls.map(([{ conversationId, requestId }]) => [
        conversationId,
        requestId,
      ])
    ).toEqual([
      ["15", firstRequestId],
      ["28", secondRequestId],
      ["28", secondRequestId],
    ]);
    expect(createChatMessage).toHaveBeenNthCalledWith(3, {
      conversationId: "28",
      content: "게시글 제목\nhaazyrn:///features/home/Home?postId=12",
      accessToken: "sender-token",
      requestId: secondRequestId,
      signal: expect.any(AbortSignal),
    });
    expect(tree.root.findAllByType("Modal")).toHaveLength(0);
    expect(tree.root.findByProps({ accessibilityLiveRegion: "polite" }).props.children).toBe(
      "채팅방에 게시글을 공유했습니다."
    );
  } finally {
    await act(async () => tree.unmount());
  }
});
