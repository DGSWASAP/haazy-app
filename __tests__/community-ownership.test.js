/* global test, expect, jest */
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
    "Image",
  ].map(name => [name, name])
);
const reaction = (root, action) =>
  root.findAllByType("Action").find(node => node.props.label?.startsWith(`${action}, `));
const CommentList = require("../tests/helpers/comment-list.cjs");

async function detail(currentUserId, check, getCount = async () => ({ count: 3 }), post = {}, api) {
  const replies = [
    { id: 3, authorId: 1, parentId: 2, content: "내 답글" },
    { id: 4, authorId: 2, parentId: 2, content: "다른 답글" },
  ];
  const load = createLoader({
    "react-native": {
      ...hosts,
      FlatList: CommentList,
      Platform: { OS: "ios" },
      StyleSheet: { create: styles => styles },
    },
    "expo-router": { useFocusEffect: effect => React.useEffect(effect, [effect]) },
    "./CommunityUI": { Avatar: "Avatar", Action: "Action", Icon: "Icon", styles: {} },
    "expo-image": { Image: "Image" },
    "../mypage/ProfileAvatar": { __esModule: true, default: "ProfileAvatar" },
    "../../services/api/community/communityApi": {
      getCommunityPhoto: async (_post, path) => ({
        type: "image/jpeg",
        size: 1,
        bytes: Uint8Array.of(path.endsWith("/1") ? 1 : 2),
      }),
      listComments: async () => [
        { id: 1, authorId: 1, content: "내 댓글", parentId: null },
        { id: 2, authorId: 2, authorNickname: "댓글 별명", content: "다른 댓글", parentId: null },
        ...replies,
      ],
      getLikeCount: getCount,
      getMyLike: async () => false,
      createComment: async () => {},
      listReplies: async () => replies,
      ...api,
    },
  });
  const PostDetail = load("src/components/community/PostDetail.js").default;
  const selected = { id: 10, ...post };
  function Detail() {
    const [liked, setLiked] = React.useState(post.liked);
    return React.createElement(PostDetail, {
      post: selected,
      token: "token",
      currentUserId,
      liked,
      onLikeChange: setLiked,
    });
  }
  let tree;
  try {
    await act(async () => {
      tree = create(React.createElement(Detail));
    });
    await check(tree.root);
  } finally {
    if (tree) await act(async () => tree.unmount());
  }
}
test("typing in the fixed composer leaves the post and top-level comment list untouched", () =>
  detail(1, async root => {
    const list = root.findByType("FlatList");
    const initialProps = list.props;
    expect(initialProps.data.map(initialProps.keyExtractor)).toEqual(["1", "2"]);
    const input = root.findByProps({ accessibilityLabel: "댓글 내용" });
    for (const draft of ["초", "초아", "초안"]) {
      await act(async () => input.props.onChangeText(draft));
      expect(input.props.value).toBe(draft);
      expect(list.props).toBe(initialProps);
    }
    expect(root.findByProps({ label: "댓글 저장" }).props.disabled).toBe(false);
  }));

test("cancelling a comment edit restores the unsent top-level draft", () =>
  detail(1, async root => {
    const press = label => act(async () => root.findByProps({ label }).props.onPress());
    const input = () => root.findByProps({ accessibilityLabel: "댓글 내용" });
    await act(async () => input().props.onChangeText("남겨둘 초안"));
    await press("댓글 더보기");
    await press("댓글 수정");
    expect(input().props.value).toBe("내 댓글");
    await act(async () => input().props.onChangeText("수정할 내용"));
    await press("댓글 수정 취소");
    expect(input().props.value).toBe("남겨둘 초안");
  }));

test("comment_and_reply_manage_controls_belong_only_to_verified_author", () =>
  detail(1, async root => {
    const actions = label =>
      root.findAllByType("Action").filter(node => node.props.label === label);
    expect(actions("댓글 더보기")).toHaveLength(1);
    expect(actions("댓글 수정")).toHaveLength(0);
    expect(actions("댓글 삭제")).toHaveLength(0);
    await act(async () => actions("댓글 더보기")[0].props.onPress());
    expect(actions("댓글 수정")).toHaveLength(1);
    expect(actions("댓글 삭제")).toHaveLength(1);
    await act(async () =>
      root.findByProps({ accessibilityLabel: "댓글 별명, 다른 댓글" }).props.onPress()
    );
    expect(actions("댓글 더보기")).toHaveLength(2);
    expect(actions("댓글 수정")).toHaveLength(0);
    await act(async () => actions("댓글 더보기")[1].props.onPress());
    expect(actions("댓글 수정")).toHaveLength(1);
    expect(actions("댓글 삭제")).toHaveLength(1);
  }));
test.each([undefined, null, 0, "1"])(
  "unverified_identity_has_no_comment_manage_controls (%s)",
  id =>
    detail(id, root => {
      expect(
        root
          .findAllByType("Action")
          .some(node => ["댓글 더보기", "댓글 수정", "댓글 삭제"].includes(node.props.label))
      ).toBe(false);
    })
);
async function feed(authorId, check, options = {}) {
  let focused = true,
    accessToken = "token",
    identityRevision = 1;
  const post = { id: "10", authorId, title: "게시글", body: "본문", name: "작성자", categoryId: 1 };
  const updatePost = options.updatePost ?? jest.fn(),
    deletePost = options.deletePost ?? jest.fn();
  const listPosts = options.listPosts || jest.fn(async () => [post]);
  const getPost = options.getPost ?? jest.fn(async () => post);
  const params = { postId: options.postId };
  let tree;
  const navigation = { setOptions: jest.fn() };
  const share = jest.fn(async () => ({}));
  const router = {
    push: jest.fn(),

    setParams: jest.fn(next => {
      Object.assign(params, next);
      tree.update(React.createElement(Component));
    }),
  };
  const load = createLoader({
    "react-native": {
      ...hosts,
      StyleSheet: { create: x => x },
      Share: { share },
      Platform: { OS: "ios" },
      BackHandler: { addEventListener: options.onBack ?? (() => ({ remove: () => {} })) },
      FlatList: CommentList,
    },
    "expo-linking": {
      createURL: (path, { queryParams }) => `haazyrn://${path}?postId=${queryParams.postId}`,
    },
    "./chat/SharePostToChat": { __esModule: true, default: "SharePostToChat" },
    "expo-router": {
      useRouter: () => router,
      useNavigation: () => navigation,
      useLocalSearchParams: () => params,
      useFocusEffect: callback =>
        React.useEffect(() => (focused ? callback() : undefined), [callback, focused]),
    },
    "@expo/vector-icons": { Ionicons: "Ionicons" },
    "../../components/community/CommunityUI": { Action: "Action", Icon: "Icon", styles: {} },
    "../../components/home/HomeFeed": {
      __esModule: true,
      default: props =>
        React.createElement(
          "HomeFeed",
          props,
          React.createElement("FlatList", {
            data: props.posts,
            renderItem: ({ item }) =>
              React.createElement("PostCard", { post: item, onOpen: props.onOpen }),
          }),
          React.createElement("Action", { label: "새 게시글 쓰기", onPress: props.onCompose })
        ),
    },
    ...(options.realDetail
      ? {
          "./CommunityUI": { Action: "Action", Icon: "Icon" },
          "expo-image": { Image: "Image" },
          "../mypage/ProfileAvatar": { __esModule: true, default: "ProfileAvatar" },
        }
      : { "../../components/community/PostDetail": { __esModule: true, default: "PostDetail" } }),
    "../../components/community/PostEditor": { __esModule: true, default: "PostEditor" },
    "../../providers/CurrentUserProvider": {
      useCurrentUser: () => ({ profile: { id: 1, grade: options.grade }, identityRevision }),
    },
    "../../services/session": {
      getAccessToken: async () => accessToken,
      subscribeSession: () => () => {},
    },
    "../../services/api/community/communityApi": {
      listPosts,
      getPost,
      updatePost,
      deletePost,
      createPost: options.createPost,
      createPostWithPhotos: options.createPostWithPhotos,
      isUncertainCreate: error => error?.code === "REQUEST_TIMEOUT",
      UNCERTAIN_CREATE_MESSAGE: "등록 결과를 확인하지 못했습니다. 게시글 목록을 먼저 확인해주세요.",
      listComments: async () => [],
      getLikeCount: async () => ({ count: 0 }),
      getMyLike: async () => false,
      ...options.reactions,
    },
  });
  const Component = load("src/screens/community/CommunityScreen.js").default;
  try {
    await act(async () => {
      tree = create(React.createElement(Component));
    });
    if (!options.postId && !options.highlights)
      await act(async () => tree.root.findByType("HomeFeed").props.onCommunityChange("feed"));
    if (options.open !== false)
      await act(async () =>
        tree.root.findByType("FlatList").props.renderItem({ item: post }).props.onOpen(post.id)
      );
    if (tree.root.findAllByType("PostDetail").length)
      await act(async () => tree.root.findByProps({ label: "게시글 더보기" }).props.onPress());
    await check(tree.root, {
      updatePost,
      deletePost,
      navigation,
      share,
      getPost,
      listPosts,
      router,
      switchSession: async () => {
        identityRevision++;
        await act(async () => tree.update(React.createElement(Component)));
      },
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
test("home posters do not fetch hidden posts and opening the feed loads once", () =>
  feed(
    1,
    async (root, { listPosts, setFocused }) => {
      const home = () => root.findByType("HomeFeed").props;
      expect(home().authenticated).toBe(true);
      expect(home().community).toBe("highlights");
      await act(async () => home().onRefresh());
      await setFocused(false);
      await setFocused(true);
      expect(listPosts).not.toHaveBeenCalled();
      await act(async () => home().onCommunityChange("feed"));
      expect(home().posts).toHaveLength(1);
      expect(home().canCompose).toBe(true);
      expect(listPosts).toHaveBeenCalledTimes(1);
      await act(async () => home().onRefresh());
      expect(listPosts).toHaveBeenCalledTimes(2);
    },
    { open: false, highlights: true }
  ));

test("approaching the community section warms the same in-flight feed without blocking posters", async () => {
  let finish;
  const listPosts = jest.fn(
    () =>
      new Promise(resolve => {
        finish = resolve;
      })
  );
  await feed(
    1,
    async root => {
      const home = () => root.findByType("HomeFeed").props;
      await act(async () => home().onCommunityApproach());
      expect(home().community).toBe("highlights");
      expect(home().loading).toBe(false);
      expect(listPosts).toHaveBeenCalledTimes(1);
      await act(async () => home().onCommunityChange("feed"));
      expect(home().loading).toBe(true);
      expect(listPosts.mock.calls[0][1].aborted).toBe(false);
      await act(async () => finish([{ id: "41", title: "새 글" }]));
      expect(home().posts[0].id).toBe("41");
      expect(listPosts).toHaveBeenCalledTimes(1);
    },
    { open: false, highlights: true, listPosts }
  );
});

test("a denied background refresh cannot reveal the old community list on the next toggle", () =>
  feed(
    1,
    async (root, { listPosts }) => {
      const home = () => root.findByType("HomeFeed").props;
      expect(home().posts).toHaveLength(1);
      await act(async () => home().onCommunityChange("highlights"));
      listPosts.mockRejectedValueOnce(Object.assign(new Error("권한 없음"), { status: 403 }));
      await act(async () => home().onCommunityApproach());
      await act(async () => home().onCommunityChange("feed"));
      expect(home().posts).toEqual([]);
      expect(home().hasMore).toBe(false);
      expect(home().error).toBe("권한 없음");
      await act(async () => home().onRefresh());
      expect(home().posts).toHaveLength(1);
    },
    { open: false }
  ));

test("another_authors_post_has_no_edit_or_delete_actions", () =>
  feed(2, root => {
    for (const label of ["게시글 수정", "게시글 삭제"]) {
      expect(root.findAllByProps({ accessibilityLabel: label })).toHaveLength(0);
    }
  }));
test("administrator opens moderation review without author edit or delete controls", () =>
  feed(
    2,
    async (root, { router, deletePost }) => {
      expect(root.findAllByProps({ label: "게시글 삭제" })).toHaveLength(0);
      expect(root.findAllByProps({ label: "게시글 수정" })).toHaveLength(0);
      await act(async () => root.findByProps({ label: "게시글 운영 조치" }).props.onPress());
      expect(router.push).toHaveBeenCalledWith({
        pathname: "/features/mypage/admin-support",
        params: { reviewPostId: "10" },
      });
      expect(deletePost).not.toHaveBeenCalled();
    },
    { grade: "ADMIN" }
  ));
test("own_post_keeps_management_and_passes_verified_id_to_comments", () =>
  feed(1, root => {
    const menuItems = ["게시글 수정", "게시글 삭제"].map(accessibilityLabel =>
      root.findByProps({ accessibilityLabel })
    );
    expect(menuItems.map(item => item.findByType("Ionicons").props.name)).toEqual([
      "create-outline",
      "trash-outline",
    ]);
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
      expect(root.findByType("HomeFeed").props.community).toBe("feed");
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

test("refresh keeps categories discovered on an older post page available for writing", async () => {
  const listPosts = jest
    .fn()
    .mockResolvedValueOnce(Array.from({ length: 10 }, (_, index) => ({ id: String(20 - index) })))
    .mockResolvedValueOnce([{ id: "10", categoryId: 3, category: "서버 분류" }])
    .mockResolvedValueOnce([]);
  await feed(
    1,
    async root => {
      const props = () => root.findByType("HomeFeed").props;
      await act(async () => props().onLoadMore());
      await act(async () => props().onRefresh());
      await act(async () => props().onCompose());
      expect(root.findByType("PostEditor").props.categories).toContainEqual({
        id: 3,
        name: "서버 분류",
      });
    },
    { listPosts, open: false }
  );
});

test("comment_submission_keeps_open_replies_and_shows_server_nickname", () =>
  detail(1, async root => {
    const actions = label =>
      root.findAllByType("Action").filter(node => node.props.label === label);
    const text = () => root.findAllByType("Text").map(node => node.props.children);
    await act(async () =>
      root.findByProps({ accessibilityLabel: "댓글 별명, 다른 댓글" }).props.onPress()
    );
    expect(text()).toContain("내 답글");
    expect(text()).toContain("댓글 별명");
    await act(async () =>
      root.findByProps({ accessibilityLabel: "댓글 내용" }).props.onChangeText("새 댓글")
    );
    await act(async () => actions("댓글 저장")[0].props.onPress());
    expect(text()).toContain("내 답글");
  }));

test("tapping a comment opens its reply composer, preserves its draft and posts to that comment", async () => {
  const createReply = jest.fn(async () => {});
  await detail(
    1,
    async root => {
      const comment = () => root.findByProps({ accessibilityLabel: "댓글 별명, 다른 댓글" });
      const input = () => root.findAllByProps({ accessibilityLabel: "대댓글 내용" });
      expect(input()).toHaveLength(0);
      expect(comment().props.accessibilityState.expanded).toBe(false);
      await act(async () => comment().props.onPress());
      expect(comment().props.accessibilityState.expanded).toBe(true);
      expect(root.findByProps({ children: "내 답글" })).toBeDefined();
      await act(async () => input()[0].props.onChangeText("새 대댓글"));
      await act(async () => comment().props.onPress());
      expect(input()).toHaveLength(0);
      await act(async () => comment().props.onPress());
      expect(input()[0].props.value).toBe("새 대댓글");
      await act(async () => root.findByProps({ label: "대댓글 저장" }).props.onPress());
      expect(createReply).toHaveBeenCalledWith(10, 2, "새 대댓글", "token");
      expect(input()[0].props.value).toBe("");
      expect(root.findByProps({ children: "다른 답글" })).toBeDefined();
    },
    undefined,
    {},
    { createReply }
  );
});

test("reply menu edits or deletes the selected reply without affecting its parent", async () => {
  let replies = [{ id: 3, authorId: 1, parentId: 2, content: "내 답글" }];
  const updateComment = jest.fn(async (_postId, _commentId, content) => {
    replies = [{ ...replies[0], content }];
    return replies[0];
  });
  const deleteReply = jest.fn(async () => {
    replies = [];
  });
  const listReplies = jest
    .fn()
    .mockImplementationOnce(async () => replies)
    .mockRejectedValueOnce(new Error("대댓글 재조회 실패"))
    .mockImplementation(async () => replies);
  await detail(
    1,
    async root => {
      const action = label => root.findByProps({ label }).props.onPress();
      const openMenu = () => root.findAllByProps({ label: "댓글 더보기" }).at(-1).props.onPress();
      const comment = () => root.findByProps({ accessibilityLabel: "댓글 별명, 다른 댓글" });
      await act(async () => comment().props.onPress());
      await act(openMenu);
      await act(async () => action("댓글 수정"));
      const input = root.findByProps({ accessibilityLabel: "대댓글 내용" });
      expect(input.props.value).toBe("내 답글");
      await act(async () => input.props.onChangeText("수정한 대댓글"));
      await act(async () => action("대댓글 저장"));
      expect(updateComment).toHaveBeenCalledWith(10, 3, "수정한 대댓글", "token");
      expect(root.findByProps({ children: "수정한 대댓글" })).toBeDefined();
      await act(openMenu);
      await act(async () => action("댓글 삭제"));
      expect(deleteReply).not.toHaveBeenCalled();
      await act(async () => action("댓글 삭제 확인"));
      expect(deleteReply).toHaveBeenCalledWith(10, 2, 3, "token");
      expect(comment().props.accessibilityState.expanded).toBe(true);
      expect(root.findAllByProps({ children: "수정한 대댓글" })).toHaveLength(0);
    },
    undefined,
    {},
    { updateComment, deleteReply, listReplies }
  );
});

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

test("reaction buttons display only icons and confirmed counts", async () => {
  let resolve;
  const response = new Promise(done => {
    resolve = done;
  });
  await detail(
    1,
    async root => {
      const like = () => reaction(root, "좋아요 추가");
      const comment = () => reaction(root, "댓글 작성으로 이동");
      const visibleCount = button => button().findByType("Text").props.children;
      expect(like().findByType("Icon").props.name).toBe("heart-outline");
      expect(comment().findByType("Icon").props.name).toBe("chatbubble-outline");
      expect(visibleCount(like)).toBe("—");
      expect(visibleCount(comment)).toBe(4);
      expect(comment().props.disabled).toBe(false);
      expect(like().props.disabled).toBe(false);
      await act(async () => resolve({ count: 0 }));
      expect(visibleCount(like)).toBe(0);
      expect(visibleCount(comment)).toBe(4);
      expect(like().props.label).toBe("좋아요 추가, 0개");
      expect(comment().props.label).toBe("댓글 작성으로 이동, 4개");
    },
    () => response
  );
});

test("the comment count includes replies and stays current when a reply is added or removed", () => {
  const comment = { id: 1, authorId: 1, content: "내 댓글", parentId: null };
  let replies = [{ id: 2, authorId: 1, parentId: 1, content: "첫 답글" }];
  const listReplies = jest.fn(async () => replies);
  return detail(
    1,
    async root => {
      const count = () => reaction(root, "댓글 작성으로 이동").findByType("Text").props.children;
      const press = label => act(async () => root.findByProps({ label }).props.onPress());
      expect(count()).toBe(2);
      await act(async () =>
        root.findByProps({ accessibilityLabel: "사용자 1, 내 댓글" }).props.onPress()
      );
      await act(async () =>
        root.findByProps({ accessibilityLabel: "대댓글 내용" }).props.onChangeText("새 답글")
      );
      listReplies.mockRejectedValueOnce(new Error("답글 조회 실패"));
      await press("대댓글 저장");
      expect(count()).toBe(3);
      await act(async () => root.findAllByProps({ label: "댓글 더보기" }).at(-1).props.onPress());
      await press("댓글 삭제");
      await press("댓글 삭제 확인");
      expect(count()).toBe(2);
    },
    undefined,
    {},
    {
      listComments: async () => [comment, ...replies],
      listReplies,
      createReply: async () => {
        const added = { id: 3, authorId: 1, parentId: 1, content: "새 답글" };
        replies = [...replies, added];
        return added;
      },
      deleteReply: async (_postId, _parentId, replyId) => {
        replies = replies.filter(reply => reply.id !== replyId);
      },
    }
  );
});

test("a successful comments read still shows its count when the likes read fails", () =>
  detail(
    1,
    root => {
      expect(reaction(root, "좋아요 추가").findByType("Text").props.children).toBe("—");
      expect(reaction(root, "댓글 작성으로 이동").findByType("Text").props.children).toBe(4);
    },
    async () => {
      throw new Error("좋아요 수 조회 실패");
    }
  ));

test("confirmed comments stay visible before the full comment list can be loaded", () => {
  const first = { id: 7, authorId: 1, content: "첫 번째 등록 댓글" };
  const second = { id: 8, authorId: 1, content: "두 번째 등록 댓글" };
  const listComments = jest
    .fn()
    .mockRejectedValueOnce(new Error("첫 댓글 조회 실패"))
    .mockRejectedValueOnce(new Error("댓글 재조회 실패"))
    .mockResolvedValueOnce([first, second]);
  const createComment = jest.fn().mockResolvedValueOnce(first).mockResolvedValueOnce(second);

  return detail(
    1,
    async root => {
      const input = () => root.findByProps({ accessibilityLabel: "댓글 내용" });
      const count = () => reaction(root, "댓글 작성으로 이동").findByType("Text").props.children;
      const publish = async content => {
        await act(async () => input().props.onChangeText(content));
        await act(async () => root.findByProps({ label: "댓글 저장" }).props.onPress());
      };

      await publish(first.content);
      expect(input().props.value).toBe("");
      expect(root.findByProps({ children: first.content })).toBeDefined();
      expect(count()).toBe("—");

      await publish(second.content);
      expect(root.findByProps({ children: first.content })).toBeDefined();
      expect(root.findByProps({ children: second.content })).toBeDefined();
      expect(count()).toBe(2);
    },
    undefined,
    {},
    { listComments, createComment }
  );
});

test("the same heart submits and cancels a like even if the count refresh fails", async () => {
  const likePost = jest.fn(async () => {});
  const unlikePost = jest.fn(async () => {});
  const getCount = jest
    .fn()
    .mockResolvedValueOnce({ count: 3 })
    .mockRejectedValueOnce(new Error("좋아요 수 조회 실패"))
    .mockResolvedValueOnce({ count: 3 });
  await detail(
    1,
    async root => {
      const add = reaction(root, "좋아요 추가");
      expect(add.findByType("Icon").props.name).toBe("heart-outline");
      expect(reaction(root, "좋아요 취소")).toBeUndefined();
      await act(async () => add.props.onPress());
      const cancel = reaction(root, "좋아요 취소");
      expect(cancel.props.selected).toBe(true);
      expect(cancel.findByType("Icon").props).toMatchObject({ name: "heart", color: "#D32F2F" });
      await act(async () => cancel.props.onPress());
      expect(reaction(root, "좋아요 추가").props.selected).toBe(false);
      expect(likePost).toHaveBeenCalledWith(10, "token");
      expect(unlikePost).toHaveBeenCalledWith(10, "token");
    },
    getCount,
    {},
    { likePost, unlikePost }
  );
});

test("a late initial like count cannot replace the count refreshed after toggling", () => {
  let resolveInitial;
  const getCount = jest
    .fn()
    .mockImplementationOnce(
      () =>
        new Promise(resolve => {
          resolveInitial = resolve;
        })
    )
    .mockResolvedValueOnce({ count: 2 });
  return detail(
    1,
    async root => {
      await act(async () => reaction(root, "좋아요 추가").props.onPress());
      await act(async () => resolveInitial({ count: 1 }));
      expect(reaction(root, "좋아요 취소").props.label).toBe("좋아요 취소, 2개");
    },
    getCount,
    {},
    { likePost: async () => {} }
  );
});

test("a list card loads missing counts and toggles its heart without opening the post", async () => {
  const getLikeCount = jest
    .fn()
    .mockResolvedValueOnce({ count: 2 })
    .mockResolvedValueOnce({ count: 3 })
    .mockResolvedValueOnce({ count: 2 });
  const listComments = jest.fn(async () => [{ id: 1 }, { id: 2, parentId: 1 }]);
  const getMyLike = jest.fn(async () => false);
  const likePost = jest.fn();
  const unlikePost = jest.fn();
  const onOpen = jest.fn();
  const onLikeChange = jest.fn();
  const onCountsChange = jest.fn();
  const load = createLoader({
    "react-native": { ...hosts, StyleSheet: { create: styles => styles } },
    "@expo/vector-icons": { Ionicons: "Ionicons" },
    "./CommunityPhoto": { __esModule: true, default: "CommunityPhoto" },
    "./CommunityUI": { Action: "Action", Icon: "Icon" },
    "../mypage/ProfileAvatar": { __esModule: true, default: "ProfileAvatar" },
    "../../services/api/community/communityApi": {
      getLikeCount,
      listComments,
      getMyLike,
      likePost,
      unlikePost,
    },
  });
  const PostCard = load("src/components/community/PostCard.js").default;
  const post = { id: "10", name: "작성자", title: "게시글", body: "본문", category: "일상" };
  let tree;
  try {
    await act(async () => {
      tree = create(
        React.createElement(PostCard, {
          post,
          token: "token",
          onOpen,
          onLikeChange,
          onCountsChange,
        })
      );
    });
    const root = tree.root;
    expect(
      root.findByProps({ accessibilityLabel: "댓글 2개" }).findByType("Text").props.children
    ).toBe(2);
    const heart = () => root.findAllByType("Action")[0];
    expect(heart().props.label).toBe("좋아요 추가, 2개");
    await act(async () => heart().props.onPress());
    expect(likePost).toHaveBeenCalledWith("10", "token", expect.any(AbortSignal));
    expect(heart().props.label).toBe("좋아요 취소, 3개");
    expect(heart().props.selected).toBe(true);
    expect(onCountsChange).toHaveBeenLastCalledWith("10", { likesCount: 3 });
    await act(async () => heart().props.onPress());
    expect(unlikePost).toHaveBeenCalledWith("10", "token", expect.any(AbortSignal));
    expect(heart().props.label).toBe("좋아요 추가, 2개");
    expect(onLikeChange).toHaveBeenLastCalledWith("10", false);
    expect(onOpen).not.toHaveBeenCalled();
    expect(listComments).toHaveBeenCalledTimes(1);
  } finally {
    if (tree) await act(async () => tree.unmount());
  }
});

test("a known list count of zero displays without fetching it again", async () => {
  const listComments = jest.fn();
  const getLikeCount = jest.fn();
  const load = createLoader({
    "react-native": { ...hosts, StyleSheet: { create: styles => styles } },
    "./CommunityUI": { Action: "Action", Icon: "Icon" },
    "../../services/api/community/communityApi": {
      getLikeCount,
      listComments,
      getMyLike: async () => false,
    },
  });
  const PostReactions = load("src/components/community/PostReactions.js").default;
  let tree;
  try {
    await act(async () => {
      tree = create(
        React.createElement(PostReactions, {
          post: { id: "10", likesCount: 0, commentsCount: 0 },
          token: "token",
        })
      );
    });
    expect(reaction(tree.root, "좋아요 추가").findByType("Text").props.children).toBe(0);
    expect(
      tree.root.findByProps({ accessibilityLabel: "댓글 0개" }).findByType("Text").props.children
    ).toBe(0);
    expect(getLikeCount).not.toHaveBeenCalled();
    expect(listComments).not.toHaveBeenCalled();
  } finally {
    if (tree) await act(async () => tree.unmount());
  }
});

test("a previously liked post opens selected and can be unliked in one tap", async () => {
  const getMyLike = jest.fn(async () => true);
  const unlikePost = jest.fn(async () => {});
  await detail(
    1,
    async root => {
      expect(getMyLike).toHaveBeenCalledWith(10, "token", expect.any(AbortSignal));
      const cancel = reaction(root, "좋아요 취소");
      expect(cancel.props.selected).toBe(true);
      await act(async () => cancel.props.onPress());
      expect(unlikePost).toHaveBeenCalledWith(10, "token");
      expect(reaction(root, "좋아요 추가").props.selected).toBe(false);
    },
    undefined,
    {},
    { getMyLike, unlikePost }
  );
});

test("an unavailable personal like state keeps one heart and allows an explicit cancellation", async () => {
  const likePost = jest.fn();
  const unlikePost = jest.fn(async () => {});
  await detail(
    1,
    async root => {
      const heart = reaction(root, "좋아요 추가");
      expect(heart.findByType("Icon").props.name).toBe("heart-outline");
      expect(root.findAllByProps({ label: "좋아요 추가" })).toHaveLength(0);
      expect(root.findAllByProps({ label: "좋아요 취소" })).toHaveLength(0);
      await act(async () => heart.props.onLongPress());
      expect(likePost).not.toHaveBeenCalled();
      expect(unlikePost).toHaveBeenCalledTimes(1);
      expect(reaction(root, "좋아요 추가").props.selected).toBe(false);
    },
    undefined,
    {},
    {
      getMyLike: async () => {
        throw new Error("404");
      },
      likePost,
      unlikePost,
    }
  );
});

test("like conflicts and missing like records reconcile the heart with the server", async () => {
  const likePost = jest.fn().mockRejectedValue(Object.assign(new Error(), { status: 409 }));
  const unlikePost = jest.fn().mockRejectedValue(Object.assign(new Error(), { status: 404 }));
  await detail(
    1,
    async root => {
      await act(async () => reaction(root, "좋아요 추가").props.onPress());
      expect(reaction(root, "좋아요 취소").props.selected).toBe(true);
      await act(async () => reaction(root, "좋아요 취소").props.onPress());
      expect(reaction(root, "좋아요 추가").props.selected).toBe(false);
      expect(root.findAllByProps({ accessibilityRole: "alert" })).toHaveLength(0);
    },
    undefined,
    {},
    { likePost, unlikePost }
  );
});

test("reopening a post keeps the last server-confirmed like for this account", () =>
  feed(1, async root => {
    const post = () => root.findByType("PostDetail").props;
    expect(post().liked).toBeUndefined();
    await act(async () => post().onLikeChange(true));
    await act(async () => root.findByProps({ label: "게시글 목록으로 돌아가기" }).props.onPress());
    await act(async () => root.findByType("HomeFeed").props.onOpen("10"));
    expect(post().liked).toBe(true);
  }));

test("community loads ten posts, retries and appends the next page only once", async () => {
  const first = Array.from({ length: 10 }, (_, index) => ({ id: String(20 - index) }));
  let rejectPage;
  const listPosts = jest
    .fn()
    .mockResolvedValueOnce(first)
    .mockImplementationOnce(() => new Promise((_, reject) => (rejectPage = reject)))
    .mockResolvedValueOnce([first.at(-1), { id: "10" }])
    .mockResolvedValueOnce([{ id: "21" }]);
  await feed(
    1,
    async root => {
      const props = () => root.findByType("HomeFeed").props;
      expect(listPosts).toHaveBeenCalledTimes(1);
      expect(listPosts.mock.calls[0][2]).toEqual({ page: 0, size: 10 });
      expect(props().posts).toEqual(first);
      expect(props().hasMore).toBe(true);

      await act(async () => {
        props().onLoadMore();
        props().onLoadMore();
      });
      expect(listPosts).toHaveBeenCalledTimes(2);
      expect(listPosts.mock.calls[1][2]).toEqual({ page: 1, size: 10 });
      expect(props().loadingMore).toBe(true);

      await act(async () => rejectPage(new Error("연결 오류")));
      expect(props().loadMoreError).toBe("연결 오류");
      expect(props().posts).toEqual(first);
      await act(async () => props().onLoadMore());
      expect(listPosts.mock.calls[2][2]).toEqual({ page: 1, size: 10 });
      expect(props().posts).toEqual([...first, { id: "10" }]);
      expect(props().hasMore).toBe(false);
      await act(async () => props().onLoadMore());
      expect(listPosts).toHaveBeenCalledTimes(3);

      await act(async () => props().onRefresh());
      expect(listPosts.mock.calls[3][2]).toEqual({ page: 0, size: 10 });
      expect(props().posts).toEqual([{ id: "21" }]);
    },
    { listPosts, open: false }
  );
});

test("community preserves the search query when returning from a post", () =>
  feed(
    1,
    async root => {
      const props = () => root.findByType("HomeFeed").props;
      await act(async () => props().onSearchQueryChange?.("도서관"));
      await act(async () => props().onOpen("10"));
      await act(async () =>
        root.findByProps({ label: "게시글 목록으로 돌아가기" }).props.onPress()
      );
      expect(props().searchQuery).toBe("도서관");
    },
    { open: false }
  ));

test("community refresh supersedes an in-flight next page", async () => {
  const first = Array.from({ length: 10 }, (_, index) => ({ id: String(index + 1) }));
  let completePage;
  const listPosts = jest
    .fn()
    .mockResolvedValueOnce(first)
    .mockImplementationOnce(() => new Promise(resolve => (completePage = resolve)))
    .mockResolvedValueOnce([{ id: "fresh" }]);
  await feed(
    1,
    async root => {
      const props = () => root.findByType("HomeFeed").props;
      await act(async () => {
        props().onLoadMore();
      });
      await act(async () => props().onRefresh());
      expect(listPosts.mock.calls[1][1].aborted).toBe(true);
      await act(async () => completePage([{ id: "stale" }]));
      expect(props().posts).toEqual([{ id: "fresh" }]);
      expect(props().loadingMore).toBe(false);
      expect(props().hasMore).toBe(false);
    },
    { listPosts, open: false }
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
test("refocus resumes a normal detail even when its first response never arrived", async () => {
  let finish;
  const getPost = jest
    .fn()
    .mockImplementationOnce(
      () =>
        new Promise(done => {
          finish = done;
        })
    )
    .mockResolvedValue({ id: "10", authorId: 1, title: "최신 글" });
  await feed(
    1,
    async (root, { setFocused, listPosts }) => {
      await act(async () => {
        void root.findByType("HomeFeed").props.onOpen("10");
      });
      await setFocused(false);
      await setFocused(true);
      expect(getPost.mock.calls.map(args => args[0])).toEqual(["10", "10"]);
      await act(async () => finish({ id: "99", title: "지난 응답" }));
      expect(root.findByType("PostDetail").props.post.title).toBe("최신 글");
      expect(listPosts).toHaveBeenCalledTimes(1);
    },
    { open: false, getPost }
  );
});

test("refocusing the same post preserves the comment draft while refreshing its content", async () => {
  const post = { id: "10", title: "이전 제목", body: "내용", authorId: 1 };
  const reactions = {
    listComments: jest
      .fn()
      .mockResolvedValueOnce([])
      .mockResolvedValue([{ id: 7, authorId: 2, content: "새로 달린 댓글" }]),
    getLikeCount: jest.fn().mockResolvedValueOnce({ count: 0 }).mockResolvedValue({ count: 3 }),
    getMyLike: jest.fn().mockResolvedValueOnce(false).mockResolvedValue(true),
  };
  let finish;
  const getPost = jest
    .fn()
    .mockResolvedValueOnce(post)
    .mockImplementationOnce(
      () =>
        new Promise(resolve => {
          finish = resolve;
        })
    )
    .mockRejectedValueOnce(Object.assign(new Error("권한 없음"), { status: 403 }));
  await feed(
    1,
    async (root, { setFocused }) => {
      const input = () => root.findByProps({ accessibilityLabel: "댓글 내용" });
      await act(async () => input().props.onChangeText("작성 중인 댓글"));
      await setFocused(false);
      await setFocused(true);
      expect(input().props.value).toBe("작성 중인 댓글");
      await act(async () => finish({ ...post, title: "갱신한 제목" }));
      expect(root.findByProps({ children: "갱신한 제목" })).toBeDefined();
      expect(root.findByProps({ children: "새로 달린 댓글" })).toBeDefined();
      expect(reaction(root, "좋아요 취소").props.label).toBe("좋아요 취소, 3개");
      expect(input().props.value).toBe("작성 중인 댓글");
      await setFocused(false);
      await setFocused(true);
      expect(root.findAllByProps({ accessibilityLabel: "댓글 내용" })).toHaveLength(0);
      expect(root.findByProps({ children: "권한 없음" })).toBeDefined();
    },
    { getPost, realDetail: true, reactions }
  );
});

test("refocusing keeps loaded comments when refreshing them fails", () => {
  const reactions = {
    listComments: jest
      .fn()
      .mockResolvedValueOnce([{ id: 7, authorId: 2, content: "확인된 댓글" }])
      .mockRejectedValueOnce(new Error("댓글 조회 실패")),
  };
  return feed(
    1,
    async (root, { setFocused }) => {
      await setFocused(false);
      await setFocused(true);
      expect(reactions.listComments).toHaveBeenCalledTimes(2);
      expect(root.findByProps({ children: "확인된 댓글" })).toBeDefined();
      expect(reaction(root, "댓글 작성으로 이동").props.label).toBe("댓글 작성으로 이동, 1개");
      expect(root.findByProps({ accessibilityRole: "alert" }).props.children).toBe(
        "댓글 조회 실패"
      );
    },
    { getPost: async () => ({ id: "10", title: "글", body: "내용" }), realDetail: true, reactions }
  );
});

test.each([true, false])(
  "a refresh preserves the outcome of a pending comment (success=%s)",
  async success => {
    let finish;
    const comment = { id: 7, authorId: 1, content: "보낸 댓글" };
    const createComment = jest.fn(
      () =>
        new Promise((resolve, reject) => {
          finish = () => (success ? resolve(comment) : reject(new Error("댓글 전송 실패")));
        })
    );
    const listComments = jest
      .fn()
      .mockResolvedValueOnce([])
      .mockResolvedValue(success ? [comment] : []);
    const getPost = jest.fn(async () => ({ id: "10", title: "글", body: "본문", authorId: 1 }));
    await feed(
      1,
      async (root, { setFocused }) => {
        await act(async () =>
          root.findByProps({ accessibilityLabel: "댓글 내용" }).props.onChangeText(comment.content)
        );
        await act(async () => {
          void root.findByProps({ label: "댓글 저장" }).props.onPress();
        });
        await setFocused(false);
        await setFocused(true);
        expect(listComments).toHaveBeenCalledTimes(1);
        await act(async () => finish());
        expect(createComment).toHaveBeenCalledTimes(1);
        expect(listComments.mock.calls.length).toBeGreaterThan(1);
        if (success) expect(root.findByProps({ children: comment.content })).toBeDefined();
        else
          expect(root.findByProps({ accessibilityRole: "alert" }).props.children).toBe(
            "댓글 전송 실패"
          );
        expect(root.findByProps({ accessibilityLabel: "댓글 내용" }).props.value).toBe(
          success ? "" : comment.content
        );
      },
      { getPost, realDetail: true, reactions: { createComment, listComments } }
    );
  }
);

test("refocusing a linked editor preserves its draft without fetching the detail or feed", () =>
  feed(
    1,
    async (root, { setFocused, getPost, listPosts }) => {
      await act(async () => root.findByProps({ label: "게시글 수정" }).props.onPress());
      await act(async () => root.findByType("PostEditor").props.onBodyChange("편집 초안"));
      await setFocused(false);
      await setFocused(true);
      expect(root.findByType("PostEditor").props.body).toBe("편집 초안");
      expect(getPost).toHaveBeenCalledTimes(1);
      expect(listPosts).not.toHaveBeenCalled();
    },
    { open: false, postId: "10" }
  ));

test.each(["create", "update", "delete"])(
  "%s completion waits for the same focused view without resending",
  async kind => {
    let finish;
    const write = jest.fn(
      () =>
        new Promise(done => {
          finish = done;
        })
    );
    const linked = kind !== "create";
    await feed(
      1,
      async (root, { setFocused, router, listPosts }) => {
        const press = label => root.findByProps({ label }).props.onPress();
        await act(async () =>
          press(
            kind === "create" ? "새 게시글 쓰기" : kind === "update" ? "게시글 수정" : "게시글 삭제"
          )
        );
        if (kind === "create")
          await act(async () => {
            root.findByType("PostEditor").props.onTitleChange("제목");
            root.findByType("PostEditor").props.onBodyChange("본문");
          });
        await act(async () => {
          void press(kind === "delete" ? "삭제 확인" : "게시글 저장");
        });
        await setFocused(false);
        await act(async () => finish());
        expect(write).toHaveBeenCalledTimes(1);
        expect(router.setParams).not.toHaveBeenCalled();
        expect(listPosts).toHaveBeenCalledTimes(linked ? 0 : 1);
        await setFocused(true);
        expect(write).toHaveBeenCalledTimes(1);
        expect(root.findByType("HomeFeed").props.notice).toContain(
          kind === "create" ? "등록" : kind === "update" ? "수정" : "삭제"
        );
        expect(listPosts).toHaveBeenCalledTimes(linked ? 1 : 2);
      },
      { open: false, postId: linked ? "10" : undefined, [kind + "Post"]: write }
    );
  }
);

test("a late delete cannot navigate or refresh after re-login to the same account", async () => {
  let finish;
  const deletePost = jest.fn(
    () =>
      new Promise(done => {
        finish = done;
      })
  );
  await feed(
    1,
    async (root, { switchSession, router, listPosts }) => {
      await act(async () => root.findByProps({ label: "게시글 삭제" }).props.onPress());
      await act(async () => {
        void root.findByProps({ label: "삭제 확인" }).props.onPress();
      });
      await switchSession();
      await act(async () => finish());
      expect(router.setParams).not.toHaveBeenCalled();
      expect(listPosts).not.toHaveBeenCalled();
      expect(root.findByType("PostDetail").props.post.id).toBe("10");
    },
    { open: false, postId: "10", deletePost }
  );
});

test.each(["success", "failure"])(
  "late update %s cannot replace another linked post",
  async outcome => {
    let finish;
    const updatePost = jest.fn(
      () =>
        new Promise((resolve, reject) => {
          finish = () =>
            outcome === "success" ? resolve() : reject(new Error("이전 글 저장 오류"));
        })
    );
    const getPost = jest.fn(async id => ({ id, authorId: 1, title: "글", body: "본문" }));
    await feed(
      1,
      async (root, { router, setFocused, listPosts }) => {
        await act(async () => root.findByProps({ label: "게시글 수정" }).props.onPress());
        await act(async () => {
          void root.findByProps({ label: "게시글 저장" }).props.onPress();
        });
        await setFocused(false);
        await act(async () => router.setParams({ postId: "11" }));
        await setFocused(true);
        await act(async () => finish());
        expect(root.findByType("PostDetail").props.post.id).toBe("11");
        expect(root.findAllByProps({ accessibilityRole: "alert" })).toHaveLength(0);
        expect(router.setParams).toHaveBeenCalledTimes(1);
        expect(listPosts).not.toHaveBeenCalled();
      },
      { postId: "10", open: false, updatePost, getPost }
    );
  }
);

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

test("detail_shares_the_current_post_and_restores_tabs_on_home", () =>
  feed(
    1,
    async (root, { share, navigation, router }) => {
      expect(navigation.setOptions).toHaveBeenLastCalledWith({ tabBarStyle: { display: "none" } });
      await act(async () => root.findByProps({ label: "게시글 공유" }).props.onPress());
      await act(async () => root.findByProps({ label: "외부로 공유" }).props.onPress());
      expect(share).toHaveBeenCalledWith(
        expect.objectContaining({ url: expect.stringContaining("postId=10") })
      );
      await act(async () => root.findByProps({ label: "게시글 공유" }).props.onPress());
      await act(async () => root.findByProps({ label: "채팅으로 공유" }).props.onPress());
      expect(root.findByType("SharePostToChat").props.post).toMatchObject({
        path: "/features/(tabs)/home/Home",
        params: { postId: "10" },
      });
      await act(async () => root.findByProps({ label: "커뮤니티 홈" }).props.onPress());
      expect(root.findAllByType("PostDetail")).toHaveLength(0);
      expect(root.findByType("HomeFeed").props.community).toBe("feed");
      expect(navigation.setOptions).toHaveBeenLastCalledWith({ tabBarStyle: undefined });
      expect(router.setParams).toHaveBeenCalledWith({ postId: undefined });
    },
    { open: false, postId: "10" }
  ));

test("post_photos_keep_order_use_intrinsic_ratio_and_show_load_failure", () =>
  detail(
    1,
    async root => {
      const photos = root.findAllByType("Image");
      expect(photos.map(photo => photo.props.source.uri)).toEqual([
        "data:image/jpeg;base64,AQ==",
        "data:image/jpeg;base64,Ag==",
      ]);
      await act(async () => photos[0].props.onLoad({ source: { width: 600, height: 900 } }));
      expect(root.findAllByType("Image")[0].props.style[1].aspectRatio).toBe(600 / 900);
      await act(async () => photos[1].props.onError());
      expect(root.findAllByProps({ accessibilityRole: "alert" })[0].props.children).toBe(
        "사진을 불러오지 못했습니다."
      );
      await act(async () =>
        root.findByProps({ label: "게시글 사진 2 다시 불러오기" }).props.onPress()
      );
      expect(root.findAllByType("Image")).toHaveLength(2);
    },
    undefined,
    { imageUrls: ["/community/posts/10/photos/1", "/community/posts/10/photos/2"] }
  ));

test("text_only_post_has_no_photo_placeholder_or_body_truncation", () =>
  detail(
    1,
    root => {
      expect(root.findAllByType("Image")).toHaveLength(0);
      expect(root.findByProps({ children: "긴 본문" }).props.numberOfLines).toBeUndefined();
      expect(root.findByProps({ accessibilityLabel: "댓글 내용" }).props.maxLength).toBe(1000);
    },
    undefined,
    { body: "긴 본문" }
  ));

test("normalize_post_keeps_only_this_posts_photo_paths", () => {
  const { normalizePost } = createLoader()("src/services/api/community/communityApi.js");
  const post = { id: 1, title: "글", content: "본문" };
  expect(normalizePost(post).imageUrls).toEqual([]);
  expect(
    normalizePost({
      ...post,
      imageUrls: [
        null,
        "file:///secret",
        "javascript:alert(1)",
        "https://example.com/photo.png",
        "/community/posts/1/photos/2",
      ],
    }).imageUrls
  ).toEqual(["/community/posts/1/photos/2"]);
});

test("bottom_bar_respects_active_route_tab_bar_visibility", async () => {
  const load = createLoader({
    "@expo/vector-icons": { Ionicons: "Ionicons" },
    "react-native": {
      ...hosts,
      Image: "Image",
      Keyboard: { addListener: () => ({ remove() {} }) },
      Platform: { OS: "ios" },
      StyleSheet: { create: value => value, flatten: value => value },
    },
  });
  const Component = load("src/components/BottomMenuBar.js").default;
  const state = { index: 0, routes: [{ key: "home", name: "home/Home" }] };
  const render = hidden =>
    React.createElement(Component, {
      state,
      navigation: {},
      descriptors: { home: { options: { tabBarStyle: hidden ? { display: "none" } : undefined } } },
    });
  let tree;
  try {
    await act(async () => {
      tree = create(render(true));
    });
    expect(tree.toJSON()).toBeNull();
    await act(async () => tree.update(render(false)));
    expect(tree.root.findAllByType("Pressable")).toHaveLength(1);
  } finally {
    if (tree) await act(async () => tree.unmount());
  }
});

test("comment_shortcut_returns_to_the_top_level_composer", () =>
  detail(1, async root => {
    const press = async label => act(async () => root.findByProps({ label }).props.onPress());
    const input = () => root.findByProps({ accessibilityLabel: "댓글 내용" });
    await act(async () => input().props.onChangeText("댓글 초안"));
    await press("댓글 더보기");
    await press("댓글 수정");
    expect(input().props.value).toBe("내 댓글");
    await act(async () => reaction(root, "댓글 작성으로 이동").props.onPress());
    expect(input().props.value).toBe("댓글 초안");
    await act(async () =>
      root.findByProps({ accessibilityLabel: "댓글 별명, 다른 댓글" }).props.onPress()
    );
    expect(root.findAllByProps({ accessibilityLabel: "대댓글 내용" })).toHaveLength(1);
    await act(async () => reaction(root, "댓글 작성으로 이동").props.onPress());
    expect(root.findAllByProps({ accessibilityLabel: "대댓글 내용" })).toHaveLength(0);
    expect(input().props.value).toBe("댓글 초안");
  }));

test("an uncertain photo create shows the refreshed list without an old search", () => {
  const submit = jest.fn(async () => {
    throw Object.assign(new Error("timeout"), { code: "REQUEST_TIMEOUT" });
  });
  const createPost = jest.fn();
  const created = { id: "20", title: "제목", body: "내용", name: "작성자", categoryId: 1 };
  const listPosts = jest.fn().mockResolvedValueOnce([]).mockResolvedValueOnce([created]);
  return feed(
    1,
    async root => {
      const feedProps = () => root.findByType("HomeFeed").props;
      await act(async () => feedProps().onSearchQueryChange("도서관"));
      expect(feedProps().searchQuery).toBe("도서관");
      await act(async () => root.findByProps({ label: "새 게시글 쓰기" }).props.onPress());
      const editor = root.findByType("PostEditor");
      const photos = [{ uri: "file:///first.png" }, { uri: "file:///second.png" }];
      await act(async () => {
        editor.props.onTitleChange("제목");
        editor.props.onBodyChange("내용");
        editor.props.onPhotosChange(photos);
      });
      const save = root.findByProps({ label: "게시글 저장" }).props.onPress;
      await act(async () => save());
      await act(async () => save());
      expect(submit).toHaveBeenCalledTimes(1);
      expect(submit.mock.calls[0][4]).toEqual(photos);
      expect(createPost).not.toHaveBeenCalled();
      expect(root.findByType("PostEditor").props.disabled).toBe(true);
      await act(async () => root.findByProps({ label: "게시글 목록에서 확인" }).props.onPress());
      expect(feedProps().searchQuery).toBeNull();
      expect(feedProps().posts).toEqual([created]);
      expect(listPosts).toHaveBeenCalledTimes(2);
      expect(submit).toHaveBeenCalledTimes(1);
    },
    { open: false, listPosts, createPost, createPostWithPhotos: submit }
  );
});

test("a feed card reserves its image and activates requests once even while a like is in flight", async () => {
  const getMyLike = jest.fn(async () => false);
  const getLikeCount = jest.fn(async () => ({ count: 1 }));
  const listComments = jest.fn(async () => []);
  let finish;
  const likePost = jest.fn(
    () =>
      new Promise(resolve => {
        finish = resolve;
      })
  );
  const load = createLoader({
    "react-native": { ...hosts, StyleSheet: { create: styles => styles } },
    "@expo/vector-icons": { Ionicons: "Ionicons" },
    "./CommunityPhoto": { __esModule: true, default: "CommunityPhoto" },
    "./CommunityUI": { Action: "Action", Icon: "Icon" },
    "../mypage/ProfileAvatar": { __esModule: true, default: "ProfileAvatar" },
    "../../services/api/community/communityApi": {
      getLikeCount,
      listComments,
      getMyLike,
      likePost,
    },
  });
  const Card = load("src/components/community/PostCard.js").default;
  const post = { id: "9", title: "제목", body: "내용", imageUrls: ["/community/posts/9/photos/8"] };
  const card = (near, data = post) =>
    React.createElement(Card, { post: data, token: "user", near });
  let tree;
  try {
    await act(async () => {
      tree = create(card(false));
    });
    expect(tree.root.findAllByType("CommunityPhoto")).toHaveLength(0);
    expect(getMyLike).not.toHaveBeenCalled();
    expect(getLikeCount).not.toHaveBeenCalled();
    expect(listComments).not.toHaveBeenCalled();
    const slot = tree.root
      .findByType("Pressable")
      .findAllByType("View")
      .find(node => node.props.style?.aspectRatio === 1);
    expect(slot).toBeDefined();
    await act(async () => tree.update(card(true)));
    expect(tree.root.findByType("CommunityPhoto").props.postId).toBe("9");
    expect(getMyLike).toHaveBeenCalledTimes(1);
    expect(getLikeCount).toHaveBeenCalledTimes(1);
    expect(listComments).toHaveBeenCalledTimes(1);
    await act(async () => {
      reaction(tree.root, "좋아요 추가").props.onPress();
    });
    const signal = likePost.mock.calls[0][2];
    await act(async () => tree.update(card(false)));
    expect(signal.aborted).toBe(false);
    await act(async () => finish());
    await act(async () => tree.update(card(true, { ...post, likesCount: 1 })));
    expect(reaction(tree.root, "좋아요 취소")).toBeDefined();
    expect(getMyLike).toHaveBeenCalledTimes(1);
    expect(listComments).toHaveBeenCalledTimes(1);
    await act(async () => tree.update(card(true, { ...post, likesCount: 4 })));
    expect(reaction(tree.root, "좋아요 취소").props.label).toBe("좋아요 취소, 4개");
    await act(async () => tree.update(card(true)));
    expect(getLikeCount).toHaveBeenCalledTimes(3);
    expect(reaction(tree.root, "좋아요 취소").props.label).toBe("좋아요 취소, 1개");
  } finally {
    if (tree) await act(async () => tree.unmount());
  }
});

test("an older card count cannot replace a mutation result or another account's count", async () => {
  const counts = [];
  const load = createLoader({
    "react-native": { ...hosts, StyleSheet: { create: styles => styles } },
    "./CommunityUI": { Action: "Action", Icon: "Icon" },
    "../../services/api/community/communityApi": {
      getMyLike: async () => false,
      likePost: async () => {},
      getLikeCount: (id, token, signal) => new Promise(resolve => counts.push({ signal, resolve })),
    },
  });
  const Card = load("src/components/community/PostReactions.js").default;
  const card = token => React.createElement(Card, { post: { id: "8", commentsCount: 0 }, token });
  let tree;
  try {
    await act(async () => {
      tree = create(card("member"));
    });
    await act(async () => {
      reaction(tree.root, "좋아요 추가").props.onPress();
    });
    await act(async () => counts[1].resolve({ count: 12 }));
    await act(async () => counts[0].resolve({ count: 11 }));
    expect(reaction(tree.root, "좋아요 취소").props.label).toBe("좋아요 취소, 12개");
    await act(async () => tree.update(card("next")));
    await act(async () => tree.update(card("current")));
    expect(counts[2].signal.aborted).toBe(true);
    await act(async () => counts[3].resolve({ count: 16 }));
    await act(async () => counts[2].resolve({ count: 14 }));
    expect(reaction(tree.root, "좋아요 추가").props.label).toBe("좋아요 추가, 16개");
  } finally {
    if (tree) await act(async () => tree.unmount());
  }
});

test("hardware back closes home search before leaving the feed", async () => {
  let back;
  const onBack = (_, callback) => {
    back = callback;
    return {
      remove: () => {
        back = null;
      },
    };
  };
  await feed(
    1,
    async root => {
      const props = () => root.findByType("HomeFeed").props;
      for (const value of ["", "학교"]) {
        await act(async () => props().onSearchQueryChange(value));
        await act(async () => {
          expect(back()).toBe(true);
        });
        expect(props().searchQuery).toBeNull();
        expect(back()).toBe(false);
      }
    },
    { open: false, onBack }
  );
});
