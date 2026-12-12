const React = require("react");
const { act, create } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");
global.IS_REACT_ACT_ENVIRONMENT = true;

test.each([false, true])(
  "explains the photo limit only for new posts (editing: %s)",
  async editing => {
    const load = createLoader({
      "react-native": Object.fromEntries(
        ["Pressable", "ScrollView", "Text", "TextInput", "View"].map(type => [type, type])
      ),
      "../../services/api/community/communityApi": { COMMUNITY_CONTENT_LIMIT: 10000 },
      "../PhotoPostDraft": { __esModule: true, default: "PhotoPostDraft" },
      "./CommunityUI": { styles: {} },
    });
    const Editor = load("src/components/community/PostEditor.js").default;
    let tree;
    try {
      await act(async () => {
        tree = create(
          React.createElement(Editor, { editing, title: "", body: "", categories: [] })
        );
      });
      const notice = tree.root
        .findAllByType("Text")
        .find(node => String(node.props.children).includes("선택한 순서대로 첨부됩니다."));
      expect(Boolean(notice)).toBe(!editing);
      expect(tree.root.findAllByType("PhotoPostDraft")).toHaveLength(editing ? 0 : 1);
    } finally {
      if (tree) await act(async () => tree.unmount());
    }
  }
);
