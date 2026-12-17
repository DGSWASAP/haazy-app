const { test } = require("node:test");
const assert = require("node:assert/strict");
const React = require("react");
const { create, act } = require("react-test-renderer");
const createLoader = require("./helpers/load-module.cjs");
const CommentList = require("./helpers/comment-list.cjs");
global.IS_REACT_ACT_ENVIRONMENT = true;
for (const editingReply of [false, true]) {
  test(`deleting a parent resets its composer even if refresh fails (editing=${editingReply})`, async () => {
    let deleted = false;
    const created = [];
    let showParent;
    function WindowedList(props) {
      const [visible, setVisible] = React.useState(true);
      showParent = setVisible;
      return React.createElement(CommentList, { ...props, data: visible ? props.data : [] });
    }
    const load = createLoader({
      "react-native": {
        ActivityIndicator: "ActivityIndicator",
        Pressable: "Pressable",
        FlatList: WindowedList,
        StyleSheet: { create: styles => styles },
        Text: "Text",
        TextInput: "Input",
        View: "View",
      },
      "./CommunityUI": { Action: "Action", Icon: "Icon" },
      "./detailStyles": { __esModule: true, default: {} },
      "./CommunityPhoto": { __esModule: true, default: "CommunityPhoto" },
      "../mypage/ProfileAvatar": { __esModule: true, default: "ProfileAvatar" },
      "../../services/api/community/communityApi": {
        listComments: async () => {
          if (deleted) throw new Error("refresh failed");
          return [{ id: "parent", authorId: 1, content: "parent" }];
        },
        getMyLike: async () => false,
        getLikeCount: async () => ({ count: 0 }),
        listReplies: async () => [
          { id: "reply", authorId: 1, parentId: "parent", content: "reply" },
        ],
        deleteComment: async () => {
          deleted = true;
        },
        createComment: async (...args) => {
          created.push(args);
        },
        createReply: async () => {
          throw new Error("must not reply to the deleted parent");
        },
        updateComment: async () => {
          throw new Error("must not edit a deleted reply");
        },
      },
    });
    const Component = load("src/components/community/PostDetail.js").default;
    let tree;
    await act(async () => {
      tree = create(
        React.createElement(Component, {
          post: { id: "post" },
          token: "token",
          currentUserId: 1,
          onLikeChange: () => {},
        })
      );
    });
    const actions = label => tree.root.findAllByType("Action").filter(x => x.props.label === label);
    await act(async () => tree.root.findByType("Pressable").props.onPress());
    if (editingReply) {
      await act(async () => actions("댓글 더보기")[1].props.onPress());
      await act(async () => actions("댓글 수정")[0].props.onPress());
      assert.equal(
        tree.root.findByProps({ accessibilityLabel: "대댓글 내용" }).props.value,
        "reply"
      );
    } else {
      await act(async () =>
        tree.root.findByProps({ accessibilityLabel: "대댓글 내용" }).props.onChangeText("draft")
      );
    }
    // A row that leaves the render window must restore its draft when it returns.
    await act(async () => showParent(false));
    assert.equal(tree.root.findAllByProps({ accessibilityLabel: "대댓글 내용" }).length, 0);
    await act(async () => showParent(true));
    assert.equal(
      tree.root.findByProps({ accessibilityLabel: "대댓글 내용" }).props.value,
      editingReply ? "reply" : "draft"
    );
    await act(async () => actions("댓글 더보기")[0].props.onPress());
    await act(async () => actions("댓글 삭제")[0].props.onPress());
    await act(async () => actions("댓글 삭제 확인")[0].props.onPress());
    assert.equal(tree.root.findAllByProps({ accessibilityLabel: "대댓글 내용" }).length, 0);
    assert.equal(tree.root.findByType("Input").props.value, "");
    await act(async () => tree.root.findByType("Input").props.onChangeText("new comment"));
    await act(async () => actions("댓글 저장")[0].props.onPress());
    assert.equal(created.length, 1);
    await act(async () => tree.unmount());
  });
}
