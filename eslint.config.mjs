// 0.48 : garde-fou contre les identifiants non définis (l'audit 0.47 a trouvé un appel à une
// fonction jamais importée, que les tests ne voyaient pas) et le code mort.
import globals from 'globals';

export default [
  { ignores: ['node_modules/**', 'build/**', 'dist/**', 'audit/**'] },
  {
    files: ['src/**/*.js', 'tests/**/*.js', 'tests/**/*.mjs', 'scripts/**/*.mjs'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: { ...globals.browser, ...globals.node } },
    rules: { 'no-undef': 'error', 'no-unused-vars': ['warn', { args: 'none', caughtErrors: 'none', ignoreRestSiblings: true }] },
  },
  {
    files: ['**/*.cjs'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'commonjs', globals: { ...globals.browser, ...globals.node } },
    rules: { 'no-undef': 'error' },
  },
];
