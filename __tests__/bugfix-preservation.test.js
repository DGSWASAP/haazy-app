const React = require("react");
const { create, act } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");

global.IS_REACT_ACT_ENVIRONMENT = true;
const load = createLoader({
  "react-native": {
    Text: "Text",
    StyleSheet: { create: value => value },
    Platform: { select: values => values.web },
    useWindowDimensions: () => ({ width: 375, height: 812 }),
  },
});
const { REGEX } = load("src/constants/regex.js");

test.each(["user@dgsw.hs.kr", "user+tag@dgsw.hs.kr", "test.user@dgsw.hs.kr"])(
  "accept valid email %s",
  value => {
    expect(REGEX.EMAIL.test(value)).toBe(true);
  }
);
test.each([
  "test@a",
  "",
  "no-at.example.com",
  "user @dgsw.hs.kr",
  "user@example.com",
  "user@gmail.com",
  "user@dgsw.hs.kr.fake.com",
])("reject invalid email %s", value => {
  expect(REGEX.EMAIL.test(value)).toBe(false);
});
test.each(["NoNumber!", "NoSpecial123", "12345678!"])("reject incomplete password %s", value => {
  expect(REGEX.PASSWORD.test(value)).toBe(false);
});
test("both themes expose the colors consumed by inputs", () => {
  const { Colors } = load("src/constants/theme/color.js");
  for (const scheme of ["light", "dark"]) {
    for (const key of ["textPrimary", "background", "border", "placeholder", "textDisabled"]) {
      expect(Colors[scheme][key]).toMatch(/^#/);
    }
  }
});
test("ErrorText hides empty messages and announces errors", async () => {
  const { ErrorText } = load("src/components/auth/ErrorText.js");
  let tree;
  await act(async () => {
    tree = create(React.createElement(ErrorText, { message: "" }));
  });
  expect(tree.toJSON()).toBeNull();
  await act(async () => tree.update(React.createElement(ErrorText, { message: "요청 실패" })));
  expect(tree.root.findByType("Text").props.accessibilityRole).toBe("alert");
  expect(tree.root.findByType("Text").props.children).toBe("요청 실패");
  await act(async () => tree.unmount());
});
