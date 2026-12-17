/* global test, expect, jest */
const React = require("react");
const { act, create } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");

global.IS_REACT_ACT_ENVIRONMENT = true;

const errand = { id: "9007199254740993", requesterId: 2, title: "도서관 책 가져오기", price: 100 };
const drawLabel = "레버를 눌러 랜덤 뽑기";

async function mount({ reduceMotion = true, previousTab = "home/Home" } = {}) {
  const back = jest.fn();
  const replace = jest.fn();
  const routes = previousTab
    ? [
        {
          name: "(tabs)",
          state: { index: 1, routes: [{ name: "register" }, { name: previousTab }] },
        },
      ]
    : [];
  routes.push({ name: "random-matching" });
  const navigation = { getState: () => ({ routes, index: routes.length - 1 }) };
  let hardwareBack;
  const signal = new AbortController().signal;
  const push = jest.fn();
  const router = { push, navigate: push, back, replace, canGoBack: () => routes.length > 1 };
  const recommendErrand = jest.fn().mockResolvedValue(errand);
  const getRecruitingErrand = jest.fn().mockResolvedValue(errand);
  const applyToErrand = jest.fn().mockResolvedValue({ errandId: errand.id, status: "APPLIED" });
  const feedback = jest.fn().mockResolvedValue();
  const scope = async () => ({ token: "fixture-token", signal });
  const transition = value => value;
  const load = createLoader({
    "@expo/vector-icons": { Ionicons: "Icon" },
    "expo-router": {
      useRouter: () => router,
      useNavigation: () => navigation,
      useFocusEffect: callback => React.useEffect(callback, [callback]),
    },
    "react-native": {
      View: "View",
      Text: "Text",
      Pressable: "Pressable",
      BackHandler: {
        addEventListener: (_, callback) => {
          hardwareBack = callback;
          return {
            remove: () => {
              hardwareBack = null;
            },
          };
        },
      },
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
    router,
    hardwareBack: () => hardwareBack(),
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

test.each(["home/Home", "mypage", null])(
  "matching returns home once from %s",
  async previousTab => {
    const ui = await mount({ previousTab });
    try {
      const toggle = ui.tree.root.findByType("HomeToggle");
      toggle.props.onChange("home");
      toggle.props.onChange("home");
      expect(ui.hardwareBack()).toBe(true);
      expect(ui.router.back).toHaveBeenCalledTimes(previousTab === "home/Home" ? 1 : 0);
      expect(ui.router.replace).toHaveBeenCalledTimes(previousTab === "home/Home" ? 0 : 1);
      if (previousTab !== "home/Home")
        expect(ui.router.replace).toHaveBeenCalledWith("/features/(tabs)/home/Home");
      expect(ui.push).not.toHaveBeenCalled();
    } finally {
      await act(async () => ui.tree.unmount());
    }
  }
);

test.each(["home/Home", null])(
  "hardware back uses the stack or recovers a standalone route (%s)",
  async previousTab => {
    const ui = await mount({ previousTab });
    try {
      expect(ui.hardwareBack()).toBe(!previousTab);
      expect(ui.router.replace).toHaveBeenCalledTimes(previousTab ? 0 : 1);
      expect(ui.router.back).not.toHaveBeenCalled();
    } finally {
      await act(async () => ui.tree.unmount());
    }
  }
);
