/* global test, expect, jest */
const React = require("react");
const { act, create } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");

global.IS_REACT_ACT_ENVIRONMENT = true;

const defaultItems = [
  {
    id: "1",
    title: "책 가져다주세요",
    price: 1000,
    photos: [{ id: 10, url: "/api/errands/1/photos/10" }],
  },
  {
    id: "2",
    title: "우산 빌려주세요",
    price: 500,
    photos: [{ id: 11, url: "/api/errands/1/photos/11" }],
  },
];

async function carousel(check, { reducedMotion = false, items = defaultItems } = {}) {
  let foreground = true;
  const scrollTo = jest.fn();
  const timers = new Set();
  const ScrollView = React.forwardRef(function MockScrollView(props, ref) {
    React.useImperativeHandle(ref, () => ({ scrollTo }));
    return React.createElement("ScrollView", props);
  });
  const getErrandPhotoSource = jest.fn(async path => ({
    uri: `https://example.test${path}`,
    headers: { Authorization: "Bearer test" },
  }));
  const { getErrandPhotos } = createLoader()("src/services/api/errand/errandApi.js");
  function useForegroundEffectMock(callback) {
    const enabled = foreground;
    React.useEffect(() => (enabled ? callback() : undefined), [callback, enabled]);
  }
  const load = createLoader(
    {
      "react-native": {
        View: "View",
        Text: "Text",
        Pressable: "Pressable",
        Image: "Image",
        ScrollView,
        Animated: {
          ScrollView,
          View: "Animated.View",
          Value: class {
            constructor(value) {
              this.value = value;
            }
            setValue(value) {
              this.value = value;
              this.listener?.({ value });
            }
            addListener(listener) {
              this.listener = listener;
            }
            removeListener() {
              this.listener = undefined;
            }
            interpolate({ inputRange, outputRange }) {
              const [start, center, end] = inputRange;
              const [base, peak] = outputRange;
              return {
                read: () => {
                  const halfWidth = this.value < center ? center - start : end - center;
                  const weight = Math.max(0, 1 - Math.abs(this.value - center) / halfWidth);
                  return base + weight * (peak - base);
                },
              };
            }
          },
          event:
            ([
              {
                nativeEvent: {
                  contentOffset: { x },
                },
              },
            ]) =>
            event => {
              x.setValue(event.nativeEvent.contentOffset.x);
            },
        },
        Platform: { OS: "ios" },
        StyleSheet: { create: value => value },
        AccessibilityInfo: {
          isReduceMotionEnabled: async () => reducedMotion,
          addEventListener: () => ({ remove() {} }),
        },
      },
      "@expo/vector-icons": { Ionicons: "Ionicons" },
      "expo-image-picker": {},
      "@services/requestId": {},
      "@services/api/errand/errandApi": { getErrandPhotos, getErrandPhotoSource },
      "../../hooks/useForegroundEffect": {
        __esModule: true,
        default: useForegroundEffectMock,
      },
    },
    {
      setTimeout: (callback, delay) => {
        const timer = setTimeout(() => {
          timers.delete(timer);
          callback();
        }, delay);
        timers.add(timer);
        return timer;
      },
      clearTimeout: timer => {
        timers.delete(timer);
        clearTimeout(timer);
      },
    }
  );
  const Component = load("src/components/home/ErrandCarousel.js").default;
  const onOpen = jest.fn();
  let tree;
  jest.useFakeTimers();
  try {
    await act(async () => {
      tree = create(React.createElement(Component, { items, onOpen }));
    });
    await act(async () =>
      tree.root.findByType("ScrollView").props.onLayout({ nativeEvent: { layout: { width: 390 } } })
    );
    const view = () => tree.root.findByType("ScrollView").props;
    await act(async () => view().onContentSizeChange());
    await check({
      root: tree.root,
      scrollTo,
      getErrandPhotoSource,
      pendingTimers: () => timers.size,
      onOpen,
      scrollEvent: x => act(async () => view().onScroll({ nativeEvent: { contentOffset: { x } } })),
      advance: elapsed => act(async () => jest.advanceTimersByTime(elapsed)),
      background: async () => {
        foreground = false;
        await act(async () => tree.update(React.createElement(Component, { items, onOpen })));
      },
    });
  } finally {
    if (tree) await act(async () => tree.unmount());
    jest.useRealTimers();
    expect(timers.size).toBe(0);
  }
}

test("carousel enlarges only the centered card and transfers emphasis while sliding", () =>
  carousel(async ({ root, scrollEvent }) => {
    const scaleAt = left =>
      root
        .findAllByType("Animated.View")
        .find(card => card.props.style[1].left === left)
        .props.style[1].transform[0].scale.read();

    expect(scaleAt(293)).toBeCloseTo(1.08);
    expect(scaleAt(473)).toBeCloseTo(1);
    await scrollEvent(270);
    expect(scaleAt(293)).toBeCloseTo(1.04);
    expect(scaleAt(473)).toBeCloseTo(1.04);
    await scrollEvent(360);
    expect(scaleAt(293)).toBeCloseTo(1);
    expect(scaleAt(473)).toBeCloseTo(1.08);
    await scrollEvent(540);
    expect(scaleAt(653)).toBeCloseTo(1.08);
  }));

test("carousel waits with each card centered, then slides one card and wraps without a jump", () =>
  carousel(async ({ root, advance, scrollEvent, scrollTo, background, pendingTimers }) => {
    expect(scrollTo).toHaveBeenLastCalledWith({ x: 180, animated: false });
    const cards = root.findAllByType("Animated.View");
    const findCard = left => cards.find(card => card.props.style[1].left === left);
    expect(findCard(293).findAllByType("Text")[0].props.children).toBe("책 가져다주세요");
    expect(findCard(653).findAllByType("Text")[0].props.children).toBe("책 가져다주세요");
    expect(findCard(653).findByType("Pressable").props.tabIndex).toBe(-1);

    await advance(2399);
    expect(scrollTo).toHaveBeenCalledTimes(1);
    await advance(1);
    expect(scrollTo).toHaveBeenLastCalledWith({ x: 360, animated: true });
    await act(async () => root.findByType("ScrollView").props.onMomentumScrollBegin());
    expect(pendingTimers()).toBe(1);
    await advance(400);
    await scrollEvent(360);
    await advance(2399);
    expect(scrollTo).toHaveBeenCalledTimes(2);
    await advance(1);
    expect(scrollTo).toHaveBeenLastCalledWith({ x: 540, animated: true });

    await scrollEvent(540);
    expect(scrollTo).toHaveBeenLastCalledWith({ x: 180, animated: false });
    await advance(2400);
    expect(scrollTo.mock.calls.slice(-2)).toEqual([
      [{ x: 180, animated: false }],
      [{ x: 360, animated: true }],
    ]);
    await background();
    expect(pendingTimers()).toBe(0);
  }));

test("a manual swipe from a paused carousel settles on the accessible copy of the card", () =>
  carousel(async ({ root, scrollEvent, scrollTo, pendingTimers }) => {
    const scroll = root.findByType("ScrollView").props;
    await act(async () =>
      root.findByProps({ accessibilityLabel: "심부름 자동 슬라이드 일시정지" }).props.onPress()
    );
    await act(async () => scroll.onScrollBeginDrag());
    await scrollEvent(540);
    await act(async () =>
      scroll.onMomentumScrollEnd({ nativeEvent: { contentOffset: { x: 540 } } })
    );
    expect(scrollTo).toHaveBeenLastCalledWith({ x: 180, animated: false });
    expect(scrollTo).toHaveBeenCalledTimes(2);
    expect(pendingTimers()).toBe(0);
  }));

test("carousel keeps advancing when the final scroll event is missing", () =>
  carousel(async ({ advance, scrollTo }) => {
    await advance(2400);
    expect(scrollTo).toHaveBeenLastCalledWith({ x: 360, animated: true });
    await advance(3399);
    expect(scrollTo).toHaveBeenCalledTimes(2);
    await advance(1);
    expect(scrollTo).toHaveBeenLastCalledWith({ x: 540, animated: true });
  }));

test("carousel keeps the six highest rewards and preserves order for equal rewards", () =>
  carousel(
    ({ root }) => {
      const cards = root
        .findAllByType("Pressable")
        .filter(
          card =>
            !card.props["aria-hidden"] && card.props.accessibilityLabel?.endsWith("심부름 보기")
        );
      expect(cards.map(card => card.findAllByType("Text")[0].props.children)).toEqual([
        "심부름 4",
        "심부름 2",
        "심부름 5",
        "심부름 7",
        "심부름 6",
        "심부름 3",
      ]);
    },
    {
      items: [10, 70, 30, 90, 70, 40, 50, 20].map((price, index) => ({
        id: String(index + 1),
        title: `심부름 ${index + 1}`,
        price,
      })),
    }
  ));

test("carousel waits again after a manual swipe and can be paused explicitly", () =>
  carousel(async ({ root, pendingTimers, onOpen, advance, scrollEvent, scrollTo }) => {
    const scroll = root.findByType("ScrollView");
    await act(async () => scroll.props.onTouchStart());
    expect(pendingTimers()).toBe(0);
    await scrollEvent(360);
    await act(async () => scroll.props.onTouchEnd());
    expect(pendingTimers()).toBe(1);
    await advance(2400);
    expect(scrollTo).toHaveBeenLastCalledWith({ x: 540, animated: true });
    await act(async () =>
      root.findByProps({ accessibilityLabel: "심부름 자동 슬라이드 일시정지" }).props.onPress()
    );
    expect(pendingTimers()).toBe(0);
    await act(async () =>
      root
        .findByProps({ accessibilityLabel: "책 가져다주세요, 1,000P, 심부름 보기" })
        .props.onPress()
    );
    expect(onOpen).toHaveBeenCalledWith("1");
  }));

test("reduced motion disables autoplay while keeping manual browsing", () =>
  carousel(
    ({ root, pendingTimers }) => {
      expect(pendingTimers()).toBe(0);
      expect(root.findByType("ScrollView").props.horizontal).toBe(true);
      expect(
        root
          .findAllByType("Animated.View")
          .every(card => card.props.style[1].transform[0].scale === 1)
      ).toBe(true);
      expect(
        root.findAllByType("Pressable").filter(card => card.props["aria-hidden"])
      ).toHaveLength(0);
    },
    { reducedMotion: true }
  ));

test("carousel cards use authorized uploaded photos and keep a logo fallback", () =>
  carousel(async ({ root, getErrandPhotoSource }) => {
    const images = root.findAllByType("Image");
    const uploaded = images.find(image => image.props.source?.uri);
    const fallback = images.find(image => typeof image.props.source === "string");
    expect(getErrandPhotoSource).toHaveBeenCalledTimes(1);
    expect(getErrandPhotoSource).toHaveBeenCalledWith(
      "/api/errands/1/photos/10",
      expect.anything()
    );
    expect(uploaded.props).toMatchObject({
      source: {
        uri: "https://example.test/api/errands/1/photos/10",
        headers: { Authorization: "Bearer test" },
      },
      resizeMode: "cover",
    });
    expect(fallback.props.source).toMatch(/logo\.png$/);
    expect(fallback.props.resizeMode).toBe("cover");
    await act(async () => uploaded.props.onError());
    expect(root.findAllByType("Image")[0].props).toMatchObject({
      source: fallback.props.source,
      resizeMode: "cover",
    });
  }));
