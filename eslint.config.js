const expoConfig = require("eslint-config-expo/flat");
const eslintPluginPrettierRecommended = require("eslint-plugin-prettier/recommended");

module.exports = [
  // Global ignores
  {
    ignores: ["dist/*", ".expo/*", "node_modules/*", "android/*", "ios/*", ".git/*"],
  },
  // Expo config (spread if it's an array)
  ...(Array.isArray(expoConfig) ? expoConfig : [expoConfig]),
  // Prettier integration (must be last)
  eslintPluginPrettierRecommended,
  // Configure import resolver for path aliases
  {
    settings: {
      "import/resolver": {
        typescript: {
          project: "./jsconfig.json",
        },
      },
    },
  },
  // Additional file-specific rules
  {
    files: ["babel.config.js", "eslint.config.js"],
    rules: {
      // Allow CommonJS in config files
    },
  },
];
