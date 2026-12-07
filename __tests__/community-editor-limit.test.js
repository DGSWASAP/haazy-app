const React = require("react");
const { create, act } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");

global.IS_REACT_ACT_ENVIRONMENT = true;

test.each([false, true])(
  "community editor preserves a long draft and shows the server limit (editing=%s)",
  async editing => {
    const load = createLoader({
      "react-native": {
        Platform: { OS: "web" },
        Pressable: "Pressable",
        ScrollView: "ScrollView",
        Text: "Text",
        TextInput: "TextInput",
        View: "View",
      },
      "../PhotoPostDraft": { default: "PhotoPostDraft", __esModule: true },
      "./CommunityUI": { styles: {} },
    });
    const Editor = load("src/components/community/PostEditor.js").default;
    const body = "가".repeat(10000);
    const onBodyChange = jest.fn();
    let tree;
    await act(async () => {
      tree = create(
        React.createElement(Editor, {
          title: "긴 게시글",
          body,
          editing,
          categories: [],
          onBodyChange,
        })
      );
    });
    try {
      const input = tree.root.findByProps({ accessibilityLabel: "게시글 내용" });
      expect(input.props.maxLength).toBe(10000);
      expect(input.props.value).toBe(body);
      expect(
        tree.root
          .findAllByType("Text")
          .some(
            node => Array.isArray(node.props.children) && node.props.children.includes("10,000")
          )
      ).toBe(true);
      await act(async () => input.props.onChangeText(body));
      expect(onBodyChange).toHaveBeenCalledWith(body);
    } finally {
      await act(async () => tree.unmount());
    }
  }
);
