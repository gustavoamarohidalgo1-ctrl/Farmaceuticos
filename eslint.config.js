module.exports = [
  {
    ignores: ["node_modules/**", ".expo/**", "server/data/**", "server/uploads/**"]
  },
  {
    files: ["**/*.js"],
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: "module",
      globals: {
        Alert: "readonly",
        FormData: "readonly",
        fetch: "readonly",
        document: "readonly",
        localStorage: "readonly",
        process: "readonly",
        window: "readonly",
        __dirname: "readonly",
        require: "readonly",
        module: "readonly",
        console: "readonly"
      },
      parserOptions: {
        ecmaFeatures: {
          jsx: true
        }
      }
    },
    rules: {
      "no-unused-vars": ["warn", { argsIgnorePattern: "^_", caughtErrors: "none" }],
      "no-undef": "error"
    }
  }
];
