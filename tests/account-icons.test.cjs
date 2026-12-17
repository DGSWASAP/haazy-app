const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const { createHash } = require("node:crypto");
const createLoader = require("./helpers/load-module.cjs");

test("account screens use the three original code points and the verified local font", () => {
  const original = require("@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/MaterialCommunityIcons.json");
  const load = createLoader({
    "@expo/vector-icons/createIconSet": (glyphs, family, asset) => ({ glyphs, family, asset }),
  });
  const icon = load("src/components/mypage/AccountIcon.js").default;
  const names = ["star-four-points-circle", "star-four-points-circle-outline", "translate"];
  assert.deepEqual(Object.keys(icon.glyphs).sort(), names);
  for (const name of names) assert.equal(icon.glyphs[name], original[name]);
  assert.equal(icon.family, "haazy-material-community");
  const font = readFileSync(resolve(__dirname, "../src/components/mypage", icon.asset));
  assert.equal(
    createHash("sha256").update(font).digest("hex"),
    "fcd17977417559314aa465d45c75383a4caa3917e9c8fc548055ee60e11130a6"
  );
});
