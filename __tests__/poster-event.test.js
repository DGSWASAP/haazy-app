/* global test, expect */
const React = require("react");
const { act, create } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");
global.IS_REACT_ACT_ENVIRONMENT = true;

test("click advances posters and HYPE selects the visible poster without submitting a vote", async () => {
  const load = createLoader({
    "expo-image": { Image: "PosterImage" },
    "react-native": {
      View: "View",
      Text: "Text",
      Image: "Image",
      Pressable: "Pressable",
      StyleSheet: { create: value => value },
    },
  });
  const Component = load("src/components/home/PosterEvent.js").default;
  let tree;
  try {
    await act(async () => {
      tree = create(React.createElement(Component));
    });
    const root = tree.root;
    const hype = () => root.findByProps({ accessibilityLabel: "현재 포스터 선택" });
    const next = root.findByProps({ accessibilityLabel: "다음 홍보 포스터 보기" });
    const dots = () => root.findByProps({ "aria-hidden": true }).findAllByType("View").slice(1);
    const activeDot = () => dots().findIndex(dot => Boolean(dot.props.style[1]));
    expect(dots()).toHaveLength(9);
    expect(activeDot()).toBe(2);
    expect(hype().props.accessibilityState.selected).toBe(false);
    await act(async () => hype().props.onPress());
    expect(hype().props.accessibilityState.selected).toBe(true);
    await act(async () => next.props.onPress());
    expect(hype().props.accessibilityState.selected).toBe(false);
    expect(root.findByProps({ accessibilityLabel: "홍보 포스터 4" }).props.source).toContain(
      "4.webp"
    );
    await act(async () => hype().props.onPress());
    expect(hype().props.accessibilityState.selected).toBe(true);
    for (let i = 0; i < 9; i++) {
      await act(async () => next.props.onPress());
      expect(activeDot()).toBe((4 + i) % 9);
      const index = activeDot();
      const images = root.findAllByType("PosterImage");
      expect(images.map(image => image.props.contentFit)).toEqual([
        "contain",
        "contain",
        "contain",
      ]);
      expect(images.map(image => image.props.source.split("/").pop())).toEqual(
        [(index + 1) % 9, (index + 8) % 9, index].map(n => n + 1 + ".webp")
      );
    }
    expect(hype().props.accessibilityState.selected).toBe(true);
    expect(next.props.accessibilityHint).toBe("현재 4번 포스터, 총 9장");
  } finally {
    if (tree) await act(async () => tree.unmount());
  }
});

test("home notice card opens the existing notice board", async () => {
  const push = jest.fn();
  const load = createLoader({
    "expo-image": { Image: "PosterImage" },
    "react-native": {
      View: "View",
      Text: "Text",
      Image: "Image",
      Pressable: "Pressable",
      StyleSheet: { create: value => value },
    },
    "expo-router": { useRouter: () => ({ push }) },
  });
  const HomeHighlights = load("src/components/home/HomeHighlights.js").default;
  let tree;
  try {
    await act(async () => {
      tree = create(React.createElement(HomeHighlights));
    });
    await act(async () =>
      tree.root.findByProps({ accessibilityLabel: "공지사항 보기" }).props.onPress()
    );
    expect(push).toHaveBeenCalledWith("/features/mypage/notices");
  } finally {
    if (tree) await act(async () => tree.unmount());
  }
});
