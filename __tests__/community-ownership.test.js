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
        { id: 2, authorId: 2, authorNickname: "댓글 별명", content: "다른 댓글", parentId: null },
      ],
      getLikeCount: getCount,
      createComment: async () => {},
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
  const getPost = jest.fn(async () => post);
  const params = { postId: options.postId };
  let tree;
  const router = {
    setParams: jest.fn(next => {
      Object.assign(params, next);
      tree.update(React.createElement(Component));
    }),
  };
  const load = createLoader({
    "react-native": {
      ...hosts,
      StyleSheet: { create: x => x },
      Platform: { OS: "ios" },
      BackHandler: { addEventListener: () => ({ remove: () => {} }) },
      FlatList: props => React.createElement("FlatList", props),
    },
    "expo-router": {
      useRouter: () => router,
      useLocalSearchParams: () => params,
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
      getPost,
      updatePost,
      deletePost,
    },
  });
  const Component = load("src/screens/community/CommunityScreen.js").default;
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
      getPost,
      listPosts,
      router,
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

test("post_link_opens_detail_and_edit_back_returns_to_that_post", () =>
  feed(
    1,
    async (root, { getPost }) => {
      expect(getPost).toHaveBeenCalledWith("10", "token", expect.anything());
      const action = label => root.findByProps({ label });
      await act(async () => action("게시글 수정").props.onPress());
      expect(root.findByType("PostEditor").props.editing).toBe(true);
      await act(async () => action("게시글 상세로 돌아가기").props.onPress());
      expect(root.findByType("PostDetail").props.post.id).toBe("10");
      expect(getPost).toHaveBeenCalledTimes(1);
    },
    { open: false, postId: "10" }
  ));

test("saving_a_deep_linked_post_reloads_the_feed_once_after_clearing_the_link", () =>
  feed(
    1,
    async (root, { listPosts, updatePost, router }) => {
      const action = label => root.findByProps({ label });
      expect(listPosts).not.toHaveBeenCalled();
      await act(async () => action("게시글 수정").props.onPress());
      await act(async () => action("게시글 저장").props.onPress());
      expect(updatePost).toHaveBeenCalledWith("10", "게시글", "본문", "token");
      expect(router.setParams).toHaveBeenCalledWith({ postId: undefined });
      expect(listPosts).toHaveBeenCalledTimes(1);
      expect(listPosts.mock.calls[0][1].aborted).toBe(false);
      await act(async () => action("새 게시글 쓰기").props.onPress());
      expect(root.findByType("PostEditor").props.editing).toBe(false);
    },
    { open: false, postId: "10" }
  ));

test.each([false, true])("editor_keeps_default_categories_with_or_without_posts (%s)", hasPosts =>
  feed(
    1,
    async root => {
      await act(async () => root.findByProps({ label: "새 게시글 쓰기" }).props.onPress());
      const editor = root.findByType("PostEditor");
      expect(editor.props.categoryId).toBe(4);
      expect(editor.props.categories.map(category => category.id)).toEqual([4, 1, 2]);
      if (hasPosts)
        expect(editor.props.categories.find(category => category.id === 2).name).toBe("서버 분류");
    },
    {
      open: false,
      listPosts: async () =>
        hasPosts ? [{ id: "20", title: "글", categoryId: 2, category: "서버 분류" }] : [],
    }
  )
);

test("comment_submission_keeps_open_replies_and_shows_server_nickname", () =>
  detail(1, async root => {
    const actions = label =>
      root.findAllByType("Action").filter(node => node.props.label === label);
    const text = () => root.findAllByType("Text").map(node => node.props.children);
    await act(async () => actions("답글 보기")[1].props.onPress());
    expect(text()).toContain("내 답글");
    expect(text()).toContain("댓글 별명");
    await act(async () =>
      root.findByProps({ accessibilityLabel: "댓글 내용" }).props.onChangeText("새 댓글")
    );
    await act(async () => actions("댓글 저장")[0].props.onPress());
    expect(text()).toContain("내 답글");
  }));

test("normalize_post_prefers_server_metadata_and_keeps_zero_counts", () => {
  const { normalizePost } = createLoader()("src/services/api/community/communityApi.js");
  expect(
    normalizePost({
      id: 10,
      title: "게시글",
      content: "본문",
      authorId: 1,
      authorName: "이름",
      authorNickname: "별명",
      categoryId: 4,
      categoryName: "일상",
      likeCount: 0,
      commentsCount: 2,
    })
  ).toMatchObject({ name: "별명", category: "일상", likesCount: 0, commentsCount: 2 });
});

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
