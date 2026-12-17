const React = require("react");
const { act, create } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");

global.IS_REACT_ACT_ENVIRONMENT = true;

test("form fields keep the light palette across system changes and honor an explicit palette", async () => {
  let scheme = null;
  const load = createLoader({
    "react-native": {
      Platform: { select: values => values.ios ?? values.default },
      StyleSheet: { create: value => value },
      View: "View",
      Text: "Text",
      TextInput: "TextInput",
      useColorScheme: () => scheme,
    },
    "@expo/vector-icons": { Ionicons: "Ionicons" },
    "expo-router": {},
  });
  const { FormField } = load("src/components/auth/FormField.js");
  const { Colors } = load("src/constants/theme/color.js");
  const render = palette => React.createElement(FormField, { label: "제목", value: "", palette });
  let tree;
  const expectPalette = palette => {
    const input = tree.root.findByType("TextInput");
    expect(Object.assign({}, ...input.props.style).color).toBe(palette.textPrimary);
    expect(input.props.placeholderTextColor).toBe(palette.placeholder);
  };

  try {
    await act(async () => {
      tree = create(render());
    });
    expectPalette(Colors.light);

    scheme = "dark";
    await act(async () => tree.update(render()));
    expectPalette(Colors.light);

    await act(async () => tree.update(render(Colors.dark)));
    expectPalette(Colors.dark);
  } finally {
    if (tree) await act(async () => tree.unmount());
  }
});

test("password visibility is local and resets after screen blur, background or the Android drawer", async () => {
  const listeners = { change: new Set(), blur: new Set() };
  let focused = true;
  const load = createLoader({
    "react-native": {
      Platform: { OS: "android", select: values => values.android ?? values.default },
      StyleSheet: { create: value => value },
      AppState: {
        currentState: "active",
        addEventListener(type, handler) {
          listeners[type].add(handler);
          return { remove: () => listeners[type].delete(handler) };
        },
      },
      View: "View",
      Text: "Text",
      TextInput: "TextInput",
      Pressable: "Pressable",
      useColorScheme: () => "dark",
    },
    "@expo/vector-icons": { Ionicons: "Ionicons" },
    "expo-router": {
      useFocusEffect: callback =>
        React.useEffect(() => (focused ? callback() : undefined), [callback, focused]),
    },
  });
  const { FormField } = load("src/components/auth/FormField.js");
  const value = "  Sample-only42  ";
  const render = editable =>
    React.createElement(
      React.Fragment,
      null,
      React.createElement(FormField, { label: "이름", value: "" }),
      ...["비밀번호", "비밀번호 확인"].map(label =>
        React.createElement(FormField, {
          key: label,
          label,
          value,
          editable,
          secureTextEntry: true,
        })
      )
    );
  let tree;
  const buttons = () => tree.root.findAllByType("Pressable");
  const toggle = async i => act(async () => buttons()[i].props.onPress());
  function check(first = true, second = true) {
    const inputs = tree.root.findAllByType("TextInput").slice(1);
    expect(inputs.map(node => node.props.secureTextEntry)).toEqual([first, second]);
    expect(inputs.map(node => node.props.value)).toEqual([value, value]);
    expect(inputs.every(node => node.props.autoCorrect === false && !node.props.spellCheck)).toBe(
      true
    );
    expect(listeners.change.size).toEqual(Number(!first) + Number(!second));
    expect(listeners.blur.size).toEqual(listeners.change.size);
  }
  try {
    await act(async () => {
      tree = create(render(true));
    });
    expect(buttons().map(node => node.props.accessibilityLabel)).toEqual([
      "비밀번호 표시",
      "비밀번호 확인 표시",
    ]);
    check();
    await toggle(1);
    check(true, false);
    expect(buttons()[1].props.accessibilityLabel).toBe("비밀번호 확인 숨기기");
    await act(async () => listeners.blur.forEach(fn => fn()));
    check();
    await toggle(0);
    await toggle(1);
    check(false, false);
    await act(async () => listeners.change.forEach(fn => fn("background")));
    check();
    await toggle(1);
    focused = false;
    await act(async () => tree.update(render(true)));
    focused = true;
    await act(async () => tree.update(render(true)));
    check();
    await toggle(0);
    await act(async () => tree.update(render(false)));
    check();
    expect(buttons().every(node => node.props.disabled)).toBe(true);
    await act(async () => tree.update(render(true)));
    check();
    await toggle(1);
  } finally {
    if (tree) await act(async () => tree.unmount());
  }
  expect(listeners.change.size + listeners.blur.size).toBe(0);
});
