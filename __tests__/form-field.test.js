const React = require("react");
const { act, create } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");

global.IS_REACT_ACT_ENVIRONMENT = true;

test("form fields follow the system palette unless the screen supplies one", async () => {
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
    "@expo/vector-icons/Ionicons": { default: "Ionicons", __esModule: true },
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
    expectPalette(Colors.dark);

    await act(async () => tree.update(render(Colors.light)));
    expectPalette(Colors.light);
  } finally {
    if (tree) await act(async () => tree.unmount());
  }
});
