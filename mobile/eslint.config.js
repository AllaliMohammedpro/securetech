const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  { ignores: ['.expo/**', 'coverage/**', 'dist/**', 'expo-env.d.ts'] },
  expoConfig,
]);
