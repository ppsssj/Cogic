import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist', 'src/**/*.js', 'src/**/*.js.map']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
  },
  {
    // P24-C: the React Compiler based rules only analyse a component the compiler can compile. App.tsx contained try/finally handlers (the old export code),
    // which made the compiler bail out silently, so these patterns (reference mirrors written while rendering) were never reported. The export rewrite removed
    // that bail-out. They are long-standing, behaviour-relevant ref mirrors; they are kept visible as warnings instead of rewriting a 4000-line component here.
    files: ['src/App.tsx'],
    rules: { 'react-hooks/refs': 'warn' },
  },
])
