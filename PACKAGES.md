# Showcase - Package Dependencies

> Last updated: December 29, 2026 (v2.5.0)

## Dependencies

| Library | Installed | Latest | What it is for |
|---|---|---|---|
| **@dnd-kit/core** | 6.3.1 | 6.3.1 | Drag and drop |
| **file-saver** | 2.0.5 | 2.0.5 | Downloads a file where the browser has no save dialog |
| **framer-motion** | 12.43.0 | 15.0.3 | Animations. Renamed `motion` by its makers, moving is optional |
| **idb** | 8.0.4 | 8.0.4 | IndexedDB wrapper for storage |
| **jszip** | 3.10.2 | 3.10.2 | ZIP files with videos |
| **lodash.debounce** | 4.0.8 | 4.0.8 | Delays the autosave until changes settle |
| **react** | 19.3.1 | 19.3.1 | User interface |
| **react-dom** | 19.3.1 | 19.3.1 | Must match react |
| **zustand** | 5.1.1 | 5.1.1 | State |

## Development

| Library | Installed | Latest | What it is for |
|---|---|---|---|
| **@axe-core/playwright** | 4.14.1 | 4.14.1 | Accessibility checks in the browser tests |
| **@eslint/js** | 10.0.1 | 10.0.1 | Lint rules |
| **@playwright/test** | 1.66.1 | 1.66.1 | Browser tests |
| **@vitejs/plugin-react** | 5.2.0 | 6.4.0 | React support for Vite |
| **eslint** | 10.17.0 | 10.17.0 | Lint |
| **eslint-plugin-react-hooks** | 7.1.1 | 7.1.1 | Lint rules for hooks |
| **fake-indexeddb** | 6.2.9 | 6.2.9 | Browser storage in unit tests |
| **fast-check** | 5.0.1 | 5.0.1 | Tests with generated input |
| **globals** | 17.15.1 | 17.15.1 | Names ESLint should know |
| **jsdom** | 31.3.0 | 31.3.0 | A browser page in unit tests |
| **knip** | 6.59.0 | 6.59.0 | Finds unused code and packages |
| **vite** | 7.3.8 | 8.4.6 | Development server and build |
| **vitest** | 5.1.2 | 5.1.2 | Unit tests |

The gate also needs these tools on the machine: gitleaks, Trivy, Semgrep and ShellCheck.

## Waiting

New major versions, each to be taken on its own with a full gate: @vitejs/plugin-react 6.4.0, framer-motion 15.0.3, vite 8.4.6. Vite and its React plugin go together.

Removed in v2.5.0, as nothing used them: `@dnd-kit/utilities`, `lodash.throttle`.

## Security

`npm run gate` checks every package, development ones included, with Trivy.

## Commands

```bash
npm outdated    # what has a newer version
npm update      # update within the ranges of package.json
npm audit       # known vulnerabilities
npm run gate    # every check before a release
```
