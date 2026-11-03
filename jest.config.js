module.exports = {
  testEnvironment: "node",
  watchman: false,
  moduleFileExtensions: ["js", "jsx", "ts", "tsx"],
  testMatch: ["**/__tests__/**/*.test.js"],
  transform: {},
  transformIgnorePatterns: [],
  moduleNameMapper: {
    "^@components/(.*)$": "<rootDir>/src/components/$1",
    "^@constants/(.*)$": "<rootDir>/src/constants/$1",
    "^@services/(.*)$": "<rootDir>/src/services/$1",
    "^@routes/(.*)$": "<rootDir>/src/routes/$1",
    "^@screens/(.*)$": "<rootDir>/src/screens/$1",
    "^@app/(.*)$": "<rootDir>/app/$1",
    "^@assets/(.*)$": "<rootDir>/assets/$1",
    "^@/(.*)$": ["<rootDir>/src/$1", "<rootDir>/$1"],
    "^~/(.*)$": ["<rootDir>/src/$1", "<rootDir>/$1"],
  },
};
