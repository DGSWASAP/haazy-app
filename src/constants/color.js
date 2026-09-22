/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://reactnativeunistyles.vercel.app), etc.
 */

/**
 * @typedef {Object} ColorTokens
 * @property {string} text - 본문 텍스트 색상
 * @property {string} background - 화면 배경 색상
 * @property {string} tint - 주요 강조 색상 (버튼, 활성 탭 등)
 * @property {string} icon - 아이콘 색상
 * @property {string} tabIconDefault - 비활성 탭 아이콘 색상
 * @property {string} tabIconSelected - 활성 탭 아이콘 색상
 */

/**
 * @typedef {Object} ColorPalette
 * @property {ColorTokens} light
 * @property {ColorTokens} dark
 */

const tintColorLight = "#0a7ea4";
const tintColorDark = "#fff";

/** @type {ColorPalette} */
export const Colors = {
  light: {
    text: "#11181C",
    background: "#fff",
    tint: tintColorLight,
    icon: "#687076",
    tabIconDefault: "#687076",
    tabIconSelected: tintColorLight,
  },
  dark: {
    text: "#ECEDEE",
    background: "#151718",
    tint: tintColorDark,
    icon: "#9BA1A6",
    tabIconDefault: "#9BA1A6",
    tabIconSelected: tintColorDark,
  },
};
