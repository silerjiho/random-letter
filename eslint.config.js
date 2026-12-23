import js from '@eslint/js'
import a11y from 'eslint-plugin-jsx-a11y'
import hooks from 'eslint-plugin-react-hooks'
import tseslint from 'typescript-eslint'

export default tseslint.config(
  { ignores: ['dist', 'private', 'screenshots'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  { files: ['**/*.tsx'], ...a11y.flatConfigs.recommended },
  { files: ['src/**/*.{ts,tsx}'], ...hooks.configs.flat['recommended-latest'] },
  { files: ['public/**'], languageOptions: { globals: { window: 'readonly', document: 'readonly' } } },
  { files: ['scripts/**'], languageOptions: { globals: { console: 'readonly', URL: 'readonly' } } },
)
