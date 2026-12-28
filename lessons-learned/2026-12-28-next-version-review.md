# Next-version review (2026-12-28)

## Text backup clicked a namesake

- **Symptom:** a Click step could hit another element with the same text while its own element was still loading.
- **Root cause:** `waitFor` tried the text backup on its very first check.
- **Fix:** the backup is tried only after 1.5 s (or half the timeout) (`src/content/actions.js`).
- **Guard:** e2e "text backup waits for the step’s own element".

## Decimals read as thousands

- **Symptom:** a row rule read `1.234` as 1234.
- **Root cause:** any mark before three digits was treated as a thousands separator.
- **Fix:** with a single such mark, the page's declared language decides (`src/content/actions.js`). A page that declares the wrong language is read by that language.
- **Guard:** e2e "row rules read decimals by the page’s language".

## Revealed password recorded

- **Symptom:** after "show password", typing was recorded in clear text.
- **Root cause:** only the field's current `type` and `autocomplete` were checked.
- **Fix:** remember fields that were ever password fields, and treat password-like names as secret (`src/content/recorder.js`).
- **Guard:** e2e "revealed and name-hinted password fields are not recorded".

## Two windows overwrote each other; failed saves were silent

- **Symptom:** plans edited in one window vanished after an edit in another; a full storage lost changes with no message.
- **Root cause:** each panel wrote its whole plan list and never listened for changes; `storage.set` errors were ignored.
- **Fix:** three-way merge on `storage.onChanged` (`src/shared/sync.js`, `storage.js`) and an error toast.
- **Guard:** `test/sync.test.js`; e2e "two panels keep each other’s plans" and "a failed save shows an error".

## e2e failed on a newer Chromium

- **Symptom:** the run stopped at the drag section, then at the first Run.
- **Root cause:** test input arrived before the drag's 0 ms click-guard timer; the popup standing in for the side panel took focus and became the target tab; one pattern had a straight apostrophe.
- **Fix:** `test/e2e.mjs`.
- **Guard:** the CI workflow runs the e2e on every pull request.
