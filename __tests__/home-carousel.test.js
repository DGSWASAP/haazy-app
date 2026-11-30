const React = require("react");
const { act, create } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");

global.IS_REACT_ACT_ENVIRONMENT = true;

async function carousel(check, reducedMotion = false) {
  let foreground = true;
  const scrollTo = jest.fn();
  const timers = new Map();
  let timerId = 0;
  const ScrollView = React.forwardRef((props, ref) => {
    React.useImperativeHandle(ref, () => ({ scrollTo }));
    return React.createElement("ScrollView", props, props.children);
  });
  const load = createLoader(
    {
      "react-native": {
        ScrollView,
        View: "View",
        Text: "Text",
        Pressable: "Pressable",
        Image: "Image",
        StyleSheet: { create: value => value },
        AccessibilityInfo: {
          isReduceMotionEnabled: async () => reducedMotion,
          addEventListener: () => ({ remove() {} }),
        },
      },
      "@expo/vector-icons": { Ionicons: "Ionicons" },
      "../../hooks/useForegroundEffect": {
        __esModule: true,
        default: callback =>
          React.useEffect(() => (foreground ? callback() : undefined), [callback, foreground]),
      },
    },
    {
      setInterval: callback => {
        timers.set(++timerId, callback);
        return timerId;
      },
      clearInterval: id => timers.delete(id),
    }
  );
  const Component = load("src/components/home/ErrandCarousel.js").default;
  const items = [
    { id: "1", title: "책 가져다주세요", price: 1000 },
    { id: "2", title: "우산 빌려주세요", price: 2000 },
  ];
  const onOpen = jest.fn();
  let tree;
  try {
    await act(async () => {
      tree = create(React.createElement(Component, { items, onOpen }));
    });
    await act(async () =>
      tree.root.findByType("ScrollView").props.onLayout({ nativeEvent: { layout: { width: 390 } } })
    );
    await check({
      root: tree.root,
      scrollTo,
      timers,
      onOpen,
      tick: async () => act(async () => [...timers.values()].forEach(callback => callback())),
      background: async () => {
        foreground = false;
        await act(async () => tree.update(React.createElement(Component, { items, onOpen })));
      },
    });
  } finally {
    if (tree) await act(async () => tree.unmount());
  }
  expect(timers.size).toBe(0);
}

test("carousel advances, loops, and stops on background", () =>
  carousel(async ({ root, tick, scrollTo, background, timers }) => {
    const track = Object.assign(
      {},
      ...[root.findByType("ScrollView").props.contentContainerStyle].flat()
    );
    expect(track.paddingRight).toBe(202);
    await tick();
    expect(scrollTo).toHaveBeenLastCalledWith({ x: 180, animated: true });
    await tick();
    expect(scrollTo).toHaveBeenLastCalledWith({ x: 0, animated: false });
    await background();
    expect(timers.size).toBe(0);
  }));

test("carousel pauses while touched and can be paused explicitly", () =>
  carousel(async ({ root, timers, onOpen }) => {
    const scroll = root.findByType("ScrollView");
    await act(async () => scroll.props.onTouchStart());
    expect(timers.size).toBe(0);
    await act(async () => scroll.props.onTouchEnd());
    expect(timers.size).toBe(1);
    await act(async () =>
      root.findByProps({ accessibilityLabel: "심부름 자동 슬라이드 일시정지" }).props.onPress()
    );
    expect(timers.size).toBe(0);
    await act(async () =>
      root
        .findByProps({ accessibilityLabel: "책 가져다주세요, 1,000P, 심부름 보기" })
        .props.onPress()
    );
    expect(onOpen).toHaveBeenCalledWith("1");
  }));

test("reduced motion disables autoplay while keeping manual browsing", () =>
  carousel(({ root, timers }) => {
    expect(timers.size).toBe(0);
    expect(root.findByType("ScrollView").props.horizontal).toBe(true);
  }, true));
