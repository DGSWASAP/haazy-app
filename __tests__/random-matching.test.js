/* global test, expect, jest */
const React = require("react");
const { act, create } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");

global.IS_REACT_ACT_ENVIRONMENT = true;

const errand = { id: "9007199254740993", requesterId: 2, title: "도서관 책 가져오기", price: 100 };
const drawLabel = "레버를 눌러 랜덤 뽑기";

async function mount({ reduceMotion = true } = {}) {
  const signal = new AbortController().signal;
  const push = jest.fn();
  const recommendErrand = jest.fn().mockResolvedValue(errand);
  const getRecruitingErrand = jest.fn().mockResolvedValue(errand);
  const applyToErrand = jest.fn().mockResolvedValue({ errandId: errand.id, status: "APPLIED" });
  const feedback = jest.fn().mockResolvedValue();
  const scope = async () => ({ token: "fixture-token", signal });
  const transition = value => value;
  const load = createLoader({
    "@expo/vector-icons": { Ionicons: "Icon" },
    "expo-router": {
      useRouter: () => ({ push, navigate: push }),
      useFocusEffect: callback => React.useEffect(callback, [callback]),
    },
    "react-native": {
      View: "View",
      Text: "Text",
      Pressable: "Pressable",
      PanResponder: { create: handlers => ({ panHandlers: handlers }) },
      StyleSheet: { create: styles => styles },
    },
    "react-native-reanimated": {
      default: { View: "Animated.View" },
      __esModule: true,
      useFrameCallback: () => {},
      useAnimatedStyle: () => ({}),
      useSharedValue(initial) {
        const ref = React.useRef({
          get: () => initial,
          set(next) {
            ref.current.get = () => next;
          },
        });
        return ref.current;
      },
      withSpring: transition,
      withSequence: (...values) => values.at(-1),
      withTiming: transition,
      Easing: { out: transition, in: transition, inOut: transition, back: () => transition },
    },
    "expo-haptics": {
      ImpactFeedbackStyle: {},
      NotificationFeedbackType: {},
      impactAsync: feedback,
      notificationAsync: feedback,
      selectionAsync: feedback,
    },
    "react-native-svg": { SvgXml: "Svg" },
    "../../src/components/home/HomeUI": { HomeToggle: "HomeToggle" },
    "../../src/components/LiquidGlassBackdrop": () => null,
    "../../src/components/SessionGate": ({ children }) => children,
    "../../src/components/GlassSelection": { useReducedMotion: () => reduceMotion },
    "../../src/hooks/useAccountScope": () => scope,
    "../../src/providers/CurrentUserProvider": { useCurrentUser: () => ({ profile: { id: 1 } }) },
    "../../src/services/api/errand/errandApi": {
      recommendErrand,
      getRecruitingErrand,
      applyToErrand,
    },
    "../../src/services/requestId": { createRequestId: () => "stable-retry-key" },
  });
  const Route = load("app/features/random-matching.js").default;
  let tree;
  await act(async () => {
    tree = create(React.createElement(Route));
  });
  const canvas = tree.root.findAllByType("View").find(view => view.props.onLayout);
  await act(async () =>
    canvas.props.onLayout({ nativeEvent: { layout: { width: 402, height: 874 } } })
  );
  const button = label =>
    tree.root
      .findAllByType("Pressable")
      .find(control => control.props.accessibilityLabel === label);
  const draw = () =>
    act(async () => {
      await button(drawLabel).props.onPress();
    });
  const texts = () =>
    tree.root
      .findAllByType("Text")
      .map(node => node.props.children)
      .flat();
  return {
    tree,
    button,
    draw,

    texts,
    recommendErrand,
    getRecruitingErrand,
    applyToErrand,
    feedback,
    push,
  };
}

test("result refreshes the errand, opens details before posting and reuses the application key on retry", async () => {
  const ui = await mount();
  ui.getRecruitingErrand.mockResolvedValueOnce({ ...errand, title: "최신 심부름 제목" });
  ui.applyToErrand.mockRejectedValueOnce(new Error("연결이 끊겼어요."));
  try {
    await ui.draw();
    expect(ui.getRecruitingErrand).toHaveBeenCalledWith(
      errand.id,
      "fixture-token",
      expect.any(AbortSignal)
    );
    expect(ui.texts()).toContain("최신 심부름 제목");
    expect(ui.feedback).not.toHaveBeenCalled();
    await act(async () => ui.button("심부름 상세 보기").props.onPress());
    expect(ui.push).toHaveBeenCalledWith({
      pathname: "/features/(tabs)/errand-detail",
      params: { id: errand.id },
    });
    expect(ui.applyToErrand).not.toHaveBeenCalled();
    await act(async () => ui.button("심부름 신청하기").props.onPress());
    expect(ui.texts()).toContain("연결이 끊겼어요.");
    await act(async () => ui.button("심부름 신청하기").props.onPress());
    expect(ui.applyToErrand.mock.calls.map(([, input]) => input.requestId)).toEqual([
      "stable-retry-key",
      "stable-retry-key",
    ]);
    expect(ui.texts()).toContain("심부름을 신청했어요");
  } finally {
    await act(async () => ui.tree.unmount());
  }
});

test("empty, failed and closed recommendations return to the same enabled draw control", async () => {
  const ui = await mount();
  ui.recommendErrand.mockResolvedValueOnce(null).mockRejectedValueOnce(new Error("조회 실패"));
  ui.getRecruitingErrand.mockResolvedValueOnce(null);
  try {
    for (const message of [
      "지금 신청할 수 있는 심부름이 없어요.",
      "조회 실패",
      "추천한 심부름의 모집이 끝났어요. 다시 뽑아주세요.",
    ]) {
      await ui.draw();
      expect(ui.texts()).toContain(message);
      expect(ui.button(drawLabel).props.disabled).toBe(false);
      expect(ui.button("심부름 신청하기")).toBeUndefined();
    }
    await ui.draw();
    expect(ui.texts()).toContain(errand.title);
  } finally {
    await act(async () => ui.tree.unmount());
  }
});
