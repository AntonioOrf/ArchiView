const { defineConfig } = require('eslint/config');
const expoConfig = require("eslint-config-expo/flat");

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ["dist/*"],
  },
  {
    files: [".maestro/**/*.mjs"],
    languageOptions: { globals: { Buffer: "readonly" } },
  }
]);
