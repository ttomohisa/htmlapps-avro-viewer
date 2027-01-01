# Avro Viewer — App Specification

Version: v1.0.5

## Purpose

Open Apache Avro Object Container Files locally and inspect their schema, metadata, block layout, and records without uploading files.

## Scope

- Open one or more `.avro` Object Container Files.
- Register supported files as separate tabs before parsing, so one broken file does not stop the remaining files from opening.
- When a file closes during inspection, skip its remaining blocks and continue with the next open file. Never publish a page result for a closed file.
- Keep status, errors, overview, schema, metadata, blocks, and data scoped to each file tab; switching tabs must never show stale state from another file.
- Allow additional `.avro` drag and drop while files are already open.
- Parse the Avro header and embedded `avro.schema`.
- Show record count, root fields, block count, codec, file size, header size, and custom metadata.
- Show schema as a hierarchical tree or raw JSON. Recursive named references terminate in a labeled reference leaf; repeated noncyclic references still expand in each location.
- Populate Raw JSON independently of tree rendering, and copy the original embedded schema text without changing its bytes or formatting.
- Compound schema nodes use native keyboard-accessible disclosures, initially expanded, with Japanese/English Expand all and Collapse all controls. Primitive and recursive-reference leaves do not expand.
- Expansion state is transient and independent per open file, survives file/Tree/Raw/language switches, and resets when the file is reopened. Late toggle events must not change another file or replace newer state.
- Tree controls are disabled in Raw view and when no compound schema is available. Copy schema is disabled without a parsed header.
- Show block record counts, stored byte sizes, and offsets.
- Preview records with 50 / 100 / 250 / 500 / 1,000 rows per page.
- Decode only blocks needed for the current page and cache a small number of recent blocks.
- Table / Record views, visible-column selection, current-page sorting, and Cell Inspector.
- Sort declared `bytes` / `fixed` logical decimals by exact numeric value without converting them to floating point, including named references, type wrappers, and a single decimal branch with nullable unions. Keep nulls last in both directions and preserve source order for equal values. Decimal display and CSV spelling remain unchanged.
- Ordinary strings and unions with multiple non-null branches retain their existing comparison; union branch identity is not retained in decoded values. Sorting remains limited to the current page.
- Copy or save the current page as CSV.
- Built-in support for `null`, `deflate`, and `snappy` codecs. Attempt `zstandard` when the browser exposes it through `DecompressionStream`.
- Decode primitive, record, enum, fixed, array, map, union, and named-reference schemas.
- Render common logical types including date, timestamps, time-millis, and decimal.
- Japanese / English UI, responsive mobile bottom navigation, and multiple-file tabs.

## Non-goals

- Editing or rewriting Avro files.
- Raw Avro binary without an Object Container File header.
- RPC payload inspection.
- SQL/query engine.
- Whole-file CSV export.

## Privacy

Runtime network access is blocked by CSP (`connect-src 'none'`). Selected files are read with browser file APIs and stay on the device.

## Header consistency

- Use EN in Japanese UI and JA in English UI, with localized target-language accessible names and titles.
- Preserve 完全ローカル処理 / Fully local processing and localized Help labels/titles.
- Show the current version from `app.config.json` as `vMAJOR.MINOR.PATCH` in the desktop footer. Keep it available in Help at every width.

## Dialog layout acceptance

- Help, Cell Inspector, and visible-column dialogs use a bounded viewport height with a fixed header and independently scrolling body.
- Narrow screens retain the safe-area-aware bottom sheet; the body fits below the header without a second outer scrollbar.
- Background scrolling is locked while a modal is open. Native Close, Escape, backdrop dismissal, and focus behavior remain intact.

## File selection and keyboard navigation

- Use one keyboard stop for the file picker and one for the data area. Move between cells with the arrow keys, Home or End, open details with Enter, and leave the table with Tab. An empty file prompts you to select another file.
- Above 620 CSS pixels, Tab reaches each file name and its close button separately. Focus stays in the file list when switching files or closing one of several files.
- At 620 CSS pixels or less, show a Close button beside the file selector. Its accessible name includes the selected filename in both languages. Closing a file focuses the selector for the remaining files. Closing the last file returns to the drop area and focuses Choose files.

## Paging, sorting and CSV

- Only the latest page request for each file may update its records, loading state or data error. This includes the initial read, Previous, Next, page jumps and changes to rows per page. Background reads must never update another file's display.
- Page number, range, Table, Record and CSV must agree. For the 205-record fixture at 100 rows per page, two quick Next actions must show and export only records 201–205, even if page 2 finishes last or fails.
- Current-page sort headers are native buttons reachable with Tab and activated by Enter / Space. Repeated activation keeps focus on the replacement header button, cycles ascending / descending / source order, and exposes localized action labels plus `aria-sort` without changing comparison or export semantics.
- CSV Copy/Save and their callbacks require a ready, valid header and no pending page load or input/data error. No active file, malformed/empty bytes, pending inspection, and failed reads cannot export. A valid zero-record container remains exportable as its column header.

## Offline application information

- Keep the app title, language switch and Help in the header. Use the desktop footer for the version, the app license and the configured GitHub link. At 820 CSS pixels or less hide the informational footer, preserving controls and operational notices.
- Finish Help with a collapsed **アプリ情報 / About this app** section. Show the same release version, a UTC build timestamp and the original license. Keep the source address readable offline. A repository link opens only at the user's request.
- Copy only the public app name, version, build time, variant and source revision when available. If clipboard access fails, offer the same text for manual copying. Never read the clipboard or include file paths or user input in this operation.
- Test both languages with a keyboard, a narrow viewport and a clean offline browser. Verify the last line of the license is reachable, Escape closes Help and keyboard focus returns to the trigger.
- Keep `src/app-info.json` aligned with `LICENSE`, the repository configuration and the actual distributed components. The builder reads these files locally through `scripts/expand-app-info.ps1`. Review the original attribution, license, notice, applicable source and distribution terms before changing a component or its recorded digest. Bundled text hashes use UTF-8 without BOM, trimmed and with LF line endings.
