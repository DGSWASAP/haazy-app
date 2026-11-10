const React = require("react");
const { create, act } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");
global.IS_REACT_ACT_ENVIRONMENT = true;
const hosts = Object.fromEntries(
  [
    "View",
    "Text",
    "TextInput",
    "Pressable",
    "ScrollView",
    "KeyboardAvoidingView",
    "ActivityIndicator",
  ].map(name => [name, name])
);
async function detail(currentUserId, check, getCount = async () => ({ count: 3 })) {
  const load = createLoader({
    "react-native": hosts,
    "./CommunityUI": { Avatar: "Avatar", Action: "Action", styles: {} },
    "../../services/api/community/communityApi": {
      listComments: async () => [
        { id: 1, authorId: 1, content: "내 댓글", parentId: null },
        { id: 2, authorId: 2, content: "다른 댓글", parentId: null },
      ],
      getLikeCount: getCount,
      listReplies: async () => [
        { id: 3, authorId: 1, parentId: 2, content: "내 답글" },
        { id: 4, authorId: 2, parentId: 2, content: "다른 답글" },
      ],
    },
  });
  let tree;
  try {
    await act(async () => {
      tree = create(
        React.createElement(load("src/components/community/PostDetail.js").default, {
          post: { id: 10 },
          token: "token",
          currentUserId,
        })
      );
    });
    await check(tree.root);
  } finally {
    if (tree) await act(async () => tree.unmount());
  }
}
test("comment_and_reply_manage_controls_belong_only_to_verified_author", () =>
  detail(1, async root => {
    const actions = label =>
      root.findAllByType("Action").filter(node => node.props.label === label);
    expect(actions("댓글 수정")).toHaveLength(1);
    expect(actions("댓글 삭제")).toHaveLength(1);
    await act(async () => actions("답글 보기")[1].props.onPress());
    expect(actions("댓글 수정")).toHaveLength(2);
    expect(actions("댓글 삭제")).toHaveLength(2);
    expect(actions("답글 작성")).toHaveLength(2);
  }));
test.each([undefined, null, 0, "1"])(
  "unverified_identity_has_no_comment_manage_controls (%s)",
  id =>
    detail(id, root => {
      expect(
        root
          .findAllByType("Action")
          .some(node => ["댓글 수정", "댓글 삭제"].includes(node.props.label))
      ).toBe(false);
    })
);
async function feed(authorId, check, options = {}) {
  let focused = true,
    accessToken = "token";
  const post = { id: "10", authorId, title: "게시글", body: "본문", name: "작성자", categoryId: 1 };
  const updatePost = jest.fn(),
    deletePost = jest.fn();
  const listPosts = options.listPosts || jest.fn(async () => [post]);
  const load = createLoader({
    "react-native": {
      ...hosts,
      StyleSheet: { create: x => x },
      Platform: { OS: "ios" },
      BackHandler: { addEventListener: () => ({ remove: () => {} }) },
      FlatList: props => React.createElement("FlatList", props),
    },
    "expo-router": {
      useRouter: () => ({}),
      useFocusEffect: callback =>
        React.useEffect(() => (focused ? callback() : undefined), [callback, focused]),
    },
    "@expo/vector-icons": { Ionicons: "Ionicons" },
    "../../components/community/CommunityUI": { Action: "Action", Icon: "Icon", styles: {} },
    "../../components/community/PostCard": { __esModule: true, default: "PostCard" },
    "../../components/community/PostDetail": { __esModule: true, default: "PostDetail" },
    "../../components/community/PostEditor": { __esModule: true, default: "PostEditor" },
    "../../providers/CurrentUserProvider": { useCurrentUser: () => ({ profile: { id: 1 } }) },
    "../../services/session": {
      getAccessToken: async () => accessToken,
      subscribeSession: () => () => {},
    },
    "../../services/api/community/communityApi": {
      listPosts,
      getPost: async () => post,
      updatePost,
      deletePost,
    },
  });
  const Component = load("src/screens/community/CommunityScreen.js").default;
  let tree;
  try {
    await act(async () => {
      tree = create(React.createElement(Component));
    });
    if (options.open !== false)
      await act(async () =>
        tree.root.findByType("FlatList").props.renderItem({ item: post }).props.onOpen(post.id)
      );
    await check(tree.root, {
      updatePost,
      deletePost,
      listPosts,
      setToken: value => {
        accessToken = value;
      },
      setFocused: async value => {
        focused = value;
        await act(async () => tree.update(React.createElement(Component)));
      },
    });
  } finally {
    if (tree) await act(async () => tree.unmount());
  }
}
test("another_authors_post_has_no_edit_or_delete_actions", () =>
  feed(2, root => {
    expect(
      root
        .findAllByType("Action")
        .filter(node => ["게시글 수정", "게시글 삭제"].includes(node.props.label))
    ).toHaveLength(0);
  }));
test("own_post_keeps_management_and_passes_verified_id_to_comments", () =>
  feed(1, root => {
    expect(
      root
        .findAllByType("Action")
        .filter(node => ["게시글 수정", "게시글 삭제"].includes(node.props.label))
    ).toHaveLength(2);
    expect(root.findByType("PostDetail").props.currentUserId).toBe(1);
  }));

test("like_count_is_unknown_while_loading_and_zero_only_after_server_confirmation", async () => {
  let resolve;
  const response = new Promise(done => {
    resolve = done;
  });
  await detail(
    1,
    async root => {
      const visibleText = () =>
        root.findAllByType("Text").map(node => [node.props.children].flat().join(""));
      expect(visibleText()).toContain("좋아요 —");
      await act(async () => resolve({ count: 0 }));
      expect(visibleText()).toContain("좋아요 0");
    },
    () => response
  );
});

test("community_blur_aborts_read_and_refocus_reloads_even_with_same_token", async () => {
  const requests = [];
  const listPosts = jest.fn(
    (token, signal) =>
      new Promise(resolve => {
        requests.push({ signal, resolve });
      })
  );
  await feed(
    1,
    async (root, { setFocused }) => {
      expect(requests).toHaveLength(1);
      await setFocused(false);
      expect(requests[0].signal.aborted).toBe(true);
      await act(async () => requests[0].resolve([{ id: "old" }]));
      expect(root.findByType("FlatList").props.data).toEqual([]);
      await setFocused(true);
      expect(requests).toHaveLength(2);
      await act(async () =>
        requests[1].resolve([{ id: "fresh", title: "new", body: "text", name: "name" }])
      );
      expect(root.findByType("FlatList").props.data.map(post => post.id)).toEqual(["fresh"]);
    },
    { listPosts, open: false }
  );
});
test("same_login_token_rotation_on_refocus_does_not_discard_community_draft", () =>
  feed(
    1,
    async (root, { setFocused, setToken }) => {
      await act(async () =>
        root
          .findAllByType("Action")
          .find(node => node.props.label === "새 게시글 쓰기")
          .props.onPress()
      );
      await act(async () => {
        root.findByType("PostEditor").props.onTitleChange("작성 중 제목");
        root.findByType("PostEditor").props.onBodyChange("작성 중 본문");
      });
      await setFocused(false);
      setToken("rotated");
      await setFocused(true);
      expect(root.findByType("PostEditor").props.title).toBe("작성 중 제목");
      expect(root.findByType("PostEditor").props.body).toBe("작성 중 본문");
    },
    { open: false }
  ));
