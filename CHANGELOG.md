# Changelog

## v1.0.5 - 2027-01-01

- Close the selected file from the file list on screens up to 620px wide. Focus returns to the list or, after the last file closes, to Choose files. Closing a file during inspection skips its remaining blocks so the next file can open.
- Keep the page number, range, Table, Record and CSV in sync when page reads finish out of order. An older read can no longer clear a newer error or enable CSV while loading.
- Point both READMEs to the standalone download and the published self-extracting HTML. Align the version, dependency and footer documentation with the app.

## v1.0.4 - 2026-12-27

- Use Tab to reach the file name and its close button separately. Focus stays in the file list when you switch files or close one of several files.

## v1.0.3 - 2026-12-26

- Use one keyboard stop for the file picker and one for the data area. Move between cells with the arrow keys, Home or End, open details with Enter, and leave the table with Tab. An empty file prompts you to select another file.
- Show the version and app license in the desktop footer. Hide the informational footer at 820px or less. Version details, source and the license remain available offline in Help at every width.
- Add a version-only copy action with a manual fallback when clipboard access is denied.

## v1.0.2 - 2026-10-10

- Keep dialog bodies within short windows without nested outer scrollbars, preserving the close control and narrow bottom sheet.
- Prevent the background page from scrolling while a dialog is open.
- Make existing current-page sorting keyboard-accessible with native header buttons, localized action labels, sort state, and focus retention after activation.
- Disable CSV Copy/Save while input or page data is unready or failed, and guard the export callbacks. Preserve header-only export for valid zero-record containers.

## v1.0.1 - 2026-10-06

- Standardize EN / JA header targets with localized accessible names and titles. Preserve the existing local-processing badge and Help localization.
- Synchronize canonical metadata and standalone header versions at v1.0.1.
- Add source, readable, root-download, and decompressed self-extract header regressions without changing responsive visibility.
- Fix current-page decimal sorting with exact coefficient comparison for declared bytes/fixed decimals, named references, wrappers, and unambiguous nullable unions. Preserve display/CSV spelling, null-last order, stable ties, and existing string/mixed-union comparison.
- Reproduce the browser-reported lexical-order defect with the original synthetic 205-record Avro file and cover precision, signs, scales, schema forms, and pagination across all release variants.

- Add keyboard-accessible schema branch disclosures and Japanese/English Expand all / Collapse all controls, with independent transient state for each open file.
- Stop self-recursive and mutually recursive named schemas at labeled reference leaves instead of overflowing the call stack; preserve repeated nonrecursive references.
- Populate Raw schema independently of tree rendering, preserve original schema copying, and cover schema/file/view/language state across all release variants.

- Preserve complete byte and fixed values, including nested values, in current-page CSV, expanded Record view, Cell Inspector, and Copy value while keeping table previews compact.
- Treat a real `__value` record field independently of the synthetic non-record root column.
- Add tiny Avro container regression tests for decoding, formatting, field selection, export ordering/visibility, and readable/self-extract/root release parity.

## v1.0.0 - 2026-09-04

- First stable release.
- Finalize the shared Data Viewer-series UI and per-file tab state handling.
- Verify multi-file loading, invalid-file isolation, paging, Cell Inspector, CSV export, Japanese/English UI, and mobile layout.
- Finalize the Browser Kitty `#16624F` labeled-file + magnifier SVG icon and favicon.
- Refresh release documentation and Japanese/English screenshots.

## v0.1.4
- redesign the Viewer icon as a labeled file with a magnifying glass
- use Browser Kitty primary color `#16624F` for the app icon and favicon
- keep the header icon and `assets/favicon.svg` visually consistent

## v0.1.3
- update the app icon and favicon to make the file type easier to recognize
- add a viewer-style magnifier motif while keeping the Browser Kitty look

## 0.1.2

- Allow files to be dropped anywhere in the app after a file is already open.
- Align long filename and close-button accessibility with the other Data Viewer apps.
- Align Japanese labels, counts, compression wording, and footer privacy wording across the Viewer series.

## 0.1.1

- Scoped read and inspection errors to each file tab
- Cleared stale schema and data when switching to a broken file
- Registered multi-file selections before inspection so one failure does not block the rest

## 0.1.0

- Initial Avro Object Container File viewer.
- Added schema tree/raw views, metadata, block layout, paginated preview, Cell Inspector, and CSV export.
- Added local null/deflate/snappy codec support.
