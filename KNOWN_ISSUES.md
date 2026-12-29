# Known issues

What was found and not fixed. A row goes when it is fixed; the changelog keeps the history.
See [REFACTOR.md](./REFACTOR.md) for what each part of the code has been through.

| ID | Area | Severity | Issue | Found in |
|---|---|---|---|---|
| KI-002 | Card | Low | Resizing with the corner handle ignores the zoom level, so the corner drifts away from the pointer when zoomed | v2.5.0 code read |
| KI-003 | Card placement | Low | On a crowded board, after 50 tries a new card is placed to the side without checking for overlap | v2.5.0 code read |
| KI-004 | Settings | Low | Turning autosave off is forgotten on reload | v2.5.0 code read |
| KI-005 | Card | Medium | A card cannot be opened or moved with the keyboard | v2.5.0 code read |
| KI-006 | Dead code | Low | Not used anywhere: `SaveMenu.jsx`, most of `src/lib`, four helpers in `storage.js` (the two that delete would also leave videos behind), `test-localStorage.html`. knip is told to ignore them until the owner decides | v2.5.0 knip |
| KI-007 | Release | Low | No CI: `npm run gate` runs only when someone starts it | v2.5.0 |
| KI-008 | Files | Low | Loading another file while a long export is still running gives the loaded presentation the name of the exported file | v2.5.0 review |
| KI-009 | Files | Low | Media still being read when another presentation is opened are added to that one | v2.5.0 review |
| KI-010 | Files | Low | A ZIP export that fails while it is built can leave the chosen file empty. The save dialog has to open first, or the browser refuses it | v2.5.0 review |
| KI-012 | Groups | Low | Opening a group always lays its cards out again, so a place given to a card by hand inside an open group is lost once the group is closed | v2.5.0 review |
| KI-013 | Presenting | Low | Exported files include the notes of the scenes, so whoever gets the file can read them. Accepted and documented; an export without notes would be a new option | v2.5.0 review |
| KI-014 | Packages | Low | New major versions wait: Vite 8 with its React plugin 6, Framer Motion 15. See PACKAGES.md | v2.5.0 |
