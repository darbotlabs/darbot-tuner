import js from "@eslint/js";
import globals from "globals";

export default [
  {
    ignores: [
      "purgatory/**",
      "DarbotTuner.WinUI/**",
      "AndrOBD/**",
      "CarHackingTools/**",
      "awesome-canbus/**",
      "freediag/**",
      "node_modules/**"
    ]
  },
  js.configs.recommended,
  {
    files: ["darbot_tuner/web_app/static/*.js"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "script",
      globals: {
        ...globals.browser,
        module: "readonly"
      }
    },
    rules: {
      "no-unused-vars": ["error", { "argsIgnorePattern": "^_" }]
    }
  }
];
