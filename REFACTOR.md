# Refactor map

What each part of this codebase has been through, and where a pass is still owed.

| File | Holds | Never holds |
|------|-------|-------------|
| `CLAUDE.md` | Links to the two files below | Rows, findings, history |
| `KNOWN_ISSUES.md` | What is open: found and not fixed. The row goes when it is fixed | What was looked at |
| `REFACTOR.md` | What was looked at, when, and what is owed | A defect's description: the cell names its `KI` ID |

**Rules**

- A cell changes only from a proof the release cycle recorded, or another report or run you can point to. No proof, no **Full**.
- A new map starts with every cell at **None on record**. Nothing is filled in from memory.
- Name a block by its file and functions, never by line numbers: those go stale with the next change.
- When a block changes, its older **Full** cells get `changed since <version>`, unless the new pass covered the whole block again.
- No secrets, nothing private, and no detail of an unfixed vulnerability. A security issue whose details are withheld is not named on a block.
- Past about 50 KB, move each section to `docs/refactor/<section>.md` and keep the rules, a line per section and "Where a pass is owed" here.

**Reading a cell:** `<scope>, <date>, <version>`, for example `Full, 2026-01-31, v1.4.0; KI-012 open`.

| Scope | Meaning |
|-------|---------|
| **Full** | The whole block went through it |
| **Changed lines** | Only the lines a release changed went through it |
| **None on record** | Nothing shows it was done |
| n/a | Does not apply to this kind of code |

**Columns:** Risk is High when the block can lose data, cross an account boundary, handle a login or move money, otherwise Normal.
Tests are split into the expected path, the paths that go wrong, and the limits (empty, huge, twice, at once).
Mutation covers decision logic; it runs in a pass over this map or with a fix from `KNOWN_ISSUES.md`, not with every feature, so an open cell is the waiting list. Failure handling means a pass that looked for swallowed errors and false success.
Performance is for screens, APIs and jobs; elsewhere n/a.

Last update: **2026-12-29, v2.5.0**, all four items closed and `npm run gate` passed on 0b039da

## 1. Storage and files

| Block | Risk | Simplify | Review | Security | Tests: happy | Tests: non-happy | Tests: edge | Mutation | Failure handling | Performance |
|---|---|---|---|---|---|---|---|---|---|---|
| **Presentation format** `src/utils/presentation.js` | High | Full, 2026-12-29, v2.5.0 | Full, 2026-12-29, v2.5.0 | Full, 2026-12-29, v2.5.0 | Full, 2026-12-29, v2.5.0 | Full, 2026-12-29, v2.5.0 | Full, 2026-12-29, v2.5.0 | None on record | Full, 2026-12-29, v2.5.0 | n/a |
| **Browser storage** `src/utils/storage.js` | High | Changed lines, 2026-12-29, v2.5.0; KI-006 open | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0 | None on record | Changed lines, 2026-12-29, v2.5.0 | n/a |
| **Save and load** `src/store/useStore.js`: `saveToStorage`, `loadFromStorage`, `newPresentation`, `applyPresentation` | High | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0; KI-004 open | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0 | None on record | Changed lines, 2026-12-29, v2.5.0 | n/a |
| **Import and export** `src/utils/export.js` | High | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0; KI-008, KI-010 open | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0 | None on record | Changed lines, 2026-12-29, v2.5.0 | n/a |
| **File and save UI** `src/components/FileMenu.jsx`, `SaveDialog.jsx`, `SaveMenu.jsx`, file handlers in `Toolbar.jsx` | High | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0 | None on record | None on record | Changed lines, 2026-12-29, v2.5.0 | None on record |
| **Startup** `src/App.jsx`: load and legacy migration | High | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0 | None on record | None on record | Changed lines, 2026-12-29, v2.5.0 | n/a |

## 2. Canvas

| Block | Risk | Simplify | Review | Security | Tests: happy | Tests: non-happy | Tests: edge | Mutation | Failure handling | Performance |
|---|---|---|---|---|---|---|---|---|---|---|
| **Card and text records** `src/store/useStore.js`: `addCard`, `updateCard`, `deleteCard`, `addTextField`, `updateTextField`, `deleteTextField` | High | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0 | None on record | Changed lines, 2026-12-29, v2.5.0 | None on record | None on record | n/a |
| **Adding media** `src/components/OrientationModal.jsx` | High | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0; KI-009 open | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0 | None on record | None on record | Changed lines, 2026-12-29, v2.5.0 | None on record |
| **Card** `src/components/Card.jsx`, `CardSettings.jsx` | Normal | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0; KI-002, KI-005 open | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0 | None on record | None on record | None on record | None on record | None on record |
| **Text** `src/components/TextField.jsx`, `ExpressionMenu.jsx` | Normal | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0 | None on record | None on record | None on record | None on record | None on record |
| **Playfield** `src/components/Playfield.jsx` | Normal | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0 | None on record | None on record | Changed lines, 2026-12-29, v2.5.0 |
| **View and background** `src/components/VerticalToolbar.jsx`, `Minimap.jsx`, `BackgroundMenu.jsx`, and their store actions | Normal | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0 | None on record | None on record | None on record | None on record | None on record |
| **Layouts** `src/store/useStore.js`: `arrangeIn*`, `calculateOptimalCardSize`; `src/components/LayoutGuides.jsx`, `LayoutCustomizationMenu.jsx` | Normal | None on record | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0 | None on record | None on record | None on record | None on record | None on record | None on record |
| **Card placement** `src/utils/position.js` | Normal | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0; KI-003 open | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0 | None on record | None on record | n/a |

## 3. Groups

| Block | Risk | Simplify | Review | Security | Tests: happy | Tests: non-happy | Tests: edge | Mutation | Failure handling | Performance |
|---|---|---|---|---|---|---|---|---|---|---|
| **Group records** `src/store/useStore.js`: `addGroup`, `updateGroup`, `deleteGroup`, `reorderGroups` | High | None on record | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0 | None on record | Changed lines, 2026-12-29, v2.5.0 | None on record | None on record | n/a |
| **Membership and order** `src/store/useStore.js`: `assignCardToGroup`, `removeCardFromGroup`, `reorderCardsInGroup`; `src/utils/groups.js` | Normal | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0 | None on record | Changed lines, 2026-12-29, v2.5.0 | n/a |
| **Group on the canvas** `src/components/GroupContainer.jsx`, `GroupThumbnail.jsx`; store: `toggleGroupExpanded`, `arrangeCardsInGroup`, `moveGroupWithCards` | Normal | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0; KI-012 open | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0 | None on record | None on record | Changed lines, 2026-12-29, v2.5.0 |
| **Group panels** `src/components/GroupsPanel.jsx`, `GroupSettings.jsx`, `GroupSettingsModal.jsx` | Normal | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0 | None on record | None on record | None on record | None on record |

## 4. Presenting

| Block | Risk | Simplify | Review | Security | Tests: happy | Tests: non-happy | Tests: edge | Mutation | Failure handling | Performance |
|---|---|---|---|---|---|---|---|---|---|---|
| **Scenes** `src/components/ScenesPanel.jsx`, `SceneThumbnail.jsx`; store: `addScene`, `updateScene`, `deleteScene`, `moveScene`, `goToScene` | Normal | Full, 2026-12-29, v2.5.0 | Full, 2026-12-29, v2.5.0 | Full, 2026-12-29, v2.5.0 | Full, 2026-12-29, v2.5.0 | Full, 2026-12-29, v2.5.0 | Full, 2026-12-29, v2.5.0 | None on record | None on record | Full, 2026-12-29, v2.5.0 |
| **Camera** `src/utils/camera.js` | Normal | Full, 2026-12-29, v2.5.0 | Full, 2026-12-29, v2.5.0 | Full, 2026-12-29, v2.5.0 | Full, 2026-12-29, v2.5.0 | Full, 2026-12-29, v2.5.0 | Full, 2026-12-29, v2.5.0 | None on record | n/a | n/a |
| **Presenting** `src/components/PresentationMode.jsx`, `PresenterView.jsx`; store: `startPresenting`, `showScene`, `toggleOverview`, `stopPresenting` | Normal | Full, 2026-12-29, v2.5.0 | Full, 2026-12-29, v2.5.0 | Full, 2026-12-29, v2.5.0 | Full, 2026-12-29, v2.5.0 | Full, 2026-12-29, v2.5.0 | Full, 2026-12-29, v2.5.0 | None on record | Full, 2026-12-29, v2.5.0 | None on record |
| **Maximized card** `src/components/MaximizedView.jsx` | Normal | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0 | None on record | None on record | None on record | None on record | None on record |

## 5. Shell

| Block | Risk | Simplify | Review | Security | Tests: happy | Tests: non-happy | Tests: edge | Mutation | Failure handling | Performance |
|---|---|---|---|---|---|---|---|---|---|---|
| **Toolbar** `src/components/Toolbar.jsx` without the file handlers, `SettingsMenu.jsx` | Normal | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0 | None on record | Changed lines, 2026-12-29, v2.5.0 | None on record | None on record | None on record |
| **Notices and errors** `src/components/Toast.jsx`, `ErrorBoundary.jsx`; store: `setNotification` | Normal | None on record | None on record | None on record | None on record | None on record | None on record | None on record | None on record | n/a |
| **Design tokens** `src/lib/theme.js`, `src/lib/animations.js` | Normal | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0 | Changed lines, 2026-12-29, v2.5.0 | None on record | None on record | None on record | None on record | None on record | n/a |

## Where a pass is owed

High risk first. A line names the block and the missing passes. It is not a task until the owner puts it on the
roadmap or approves it.

1. **Every High-risk block**: mutation tests.
2. **Browser storage, Save and load, Import and export, Startup**: a full review of the whole block. v2.5.0 covered the lines it changed, which is most of them.
3. **Group records**: simplify, and the ways a change can go wrong.
4. **Layouts, Notices and errors, Toolbar**: every pass, apart from the lines v2.5.0 changed.
5. **Card, Text**: tests for resizing and editing, and keyboard use (KI-005).
