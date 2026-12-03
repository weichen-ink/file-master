# Changelog (file-master)

## [1.3.8] - 2026-12-03

- Add space around the workspace and operation log dialogs on mobile.
- Align the log search, filters, results, and actions, and simplify the empty state.
- Keep settings toggles fully visible on narrow screens.

## [1.3.7] - 2026-12-03

- Restore the workspace and operation log shortcuts on mobile by keeping their chevrons in a narrow trailing column.

## [1.3.6] - 2026-12-03

- Align settings headings, inputs, and navigation chevrons with Post Master, including on mobile.
- Simplify the connection test row and remove the extra outline around its button.
- Rename the settings shortcut to “Open File Master workspace”.

## [1.3.5] - 2026-12-02

- Compact the folder scope picker across Broken Links, Unused Files, Duplicate Files, and Batch Migration wizards: place selected folder chips inline beside the include/exclude labels and remove redundant empty-state rows.
- Re-open the folder autocomplete dropdown immediately when clicking the already-focused folder input after selecting a folder.

## [1.3.4] - 2026-12-02

- Rename the Hub title from `File Master Hub` to `File Master` and add `📁` emoji prefixes to File Master menu items for visual consistency.
- Add a `📁 File Master` submenu to the note editor right-click menu for quick attachment actions on the active note.
- Include other Obsidian plugins' active `data.json` configurations when scanning for unused local and remote files so configured assets (logos, favicons, OG covers, watermarks) are not falsely flagged.

## [1.3.3] - 2026-12-01

- Remove `:has()` selectors from mobile settings CSS to avoid Obsidian CSS lint performance warnings.
- Switch `README.md` to English with explicit `Installation` and `Usage` sections, linking to `README.zh-CN.md` for Simplified Chinese documentation.

## [1.3.2] - 2026-12-01

- Hide Obsidian's native `.modal-header` inside custom-chrome modals on mobile to eliminate the empty top gap in the Hub dialog.
- Keep settings navigation chevrons and toggle switches right-aligned on mobile, and restore clear borders, backgrounds, and full-width alignment for settings inputs, selects, and textareas.

## [1.3.1] - 2026-12-01

- Left-align two-column metadata items in the settings About footer with colons and unified muted text/link colors, and standardize Chinese footer labels to equal 4-character width.
- Make Simplified Chinese the default `README.md` with a linked `README.en.md`.

## [1.3.0] - 2026-11-27

- Restore visible remove icons in the folder selector and give them larger touch targets on mobile.
- Simplify the search focus ring and keep long folder paths within the selector on narrow screens.

## [1.2.12] - 2026-11-27

### Folder scope and upload recovery

- Add per-run folder inclusion and exclusion to batch migration, duplicate detection, orphan cleanup, and link health checks. Keep vault-wide reference checks for attachment safety.
- Protect upload recovery records during resume, retry, and discard. Stale resume dialogs stop before uploading, and failed retries can save progress once the recovery record is available.
- Add a Node.js Obsidian simulator for development and regression testing, with runnable examples in the contribution guide.

## [1.2.11] - 2026-11-27

### Pending Upload Resume & Discard
- Mount the resumed pending-upload wizard inside the Hub navigator so clicking Cancel returns to the Hub instead of closing it, and refresh the Hub task banner automatically on return.
- Add a Discard task button on resumed upload confirmation and partial-failure result views to clear `migration-pending.json`, and automatically clean up stale checkpoints whose local files no longer exist.

## [1.2.10] - 2026-11-20

### Gallery Insertion Position and Shared File-List Styles
- Read the latest note selection when inserting from the docked gallery or opening its preview, so moving the cursor while the gallery remains open does not insert at an old position.
- Align the Original / WebP selector with the filters and share its selected colors with the grid / list controls.
- Unify file-row hover backgrounds and filename link colors across Hub workflows, including unused-file results, uploads, duplicate files, trash, and vault overview.
- Add a regression test for sidebar insertion after moving the cursor without a pointer event.

## [1.2.9] - 2026-11-18

### Strict Peer Version Handshake
- Tighten `MIN_SERVER_VERSION` to `1.2.8` (paired with `file-master-server` `1.2.8` requiring plugin `1.2.9+`) so both sides enforce the latest conflict-verification, server-side pagination, and share-integrity contracts.

## [1.2.8] - 2026-11-18

### Link Identity Precision, Fragment & Title Preservation, Server Pagination & UI Polish
- Unify link tokenization, vault target identity resolution, and link formatting in `src/link-syntax.js`: honor authoritative host `getFirstLinkpathDest` resolution and Markdown vs. WikiLink relative semantics so same-basename attachments across root, sibling, and nested subdirectories (`./`, `../`, unprefixed subdirectories, and `%20`-encoded paths) never mis-rewrite or mis-count unrelated files.
- Preserve URL fragments (`#page=5`, `#t=30`), hover titles (`"Chapter five"`), and Markdown table escaped pipes (`\|`) bidirectionally across WikiLinks, Markdown links/embeds, and JSON Canvas `file` ↔ `link` (`subpath` ↔ `#fragment`) conversions while keeping fenced and inline code segments untouched.
- Support linear-time balanced-parentheses remote filenames and WebP `pubUrl` links across scanning, download, rename, and duplicate merge, and preserve batch migration checkpoints during single-file uploads.
- Connect remote gallery and file browsers to the server's `/api/modules/image-host/files/query` paginated endpoint with automatic fallback for older servers, and decouple all 53 source modules to zero circular dependencies via `modal-registry.js`.
- Refine Hub cards, Vault Overview proportions, Remote Gallery toolbar/cards, Health Check rows, and mobile responsive touch targets using Obsidian theme tokens.

## [1.2.7] - 2026-11-17

### Cross-Origin Token Protection & Plain-HTTP Security Hint
- Restrict `Authorization: Bearer` headers during duplicate-merge hash verification to remote URLs matching the configured `serverUrl` origin, preventing API token leakage if a remote item points to a different host.
- Display a bilingual security warning in plugin settings when a non-local `http://` server URL is configured, reminding users to prefer HTTPS and to exclude `.obsidian/plugins/file-master/data.json` when syncing vaults via Git or third-party tools.

## [1.2.6] - 2026-11-16

### Vault Overview Upgrade, Unified File-Row Hover & Local Image Cache Refresh
- Upgrade `VaultAnalyticsModal` with a storage proportion bar, actionable health diagnostics (`Action needed` / `Healthy` pills + one-click wizard shortcuts), and a paginated 5-per-page largest attachments list using unified segmented filter controls.
- Unify hover highlight and brand filename color transitions across all `fileActionRow` lists (orphan wizard, batch migrate, duplicate wizard, active note, remote trash, remote rename, and analytics), and fix duplicate metadata dots.
- Add `refreshRemoteImageCache` to reload modified remote images in open notes without altering Markdown: triggered automatically on overwrite uploads and manually via Hub and the note `file-menu` (`File Master: Refresh local image cache`).

## [1.2.5] - 2026-11-16

### Upload Conflict Resolution, Target Verification & Modal Polish
- Forward confirmed overwrite target headers (`X-Conflict-Target-Year/Month/Filename/Sha256`) from both `IncomingFileModal` and batch migration (`transfers.js`), bypassing SHA-256 deduplication on explicit overwrite.
- Guard async rename availability checks against stale confirmations when the user edits the filename or switches actions before the check completes.
- Polish `IncomingFileModal` and conflict resolution dialogs: compact left preview card, aligned destination/filename widths, uncropped equal-height comparison cards, unified `hard-drive`/`folder`/`lock` metadata with dot separators, and consistent hover animations.

## [1.2.4] - 2026-11-15

### Reliability, Format Support & Hub Connection UX
- Index renamed `referenceUrls` across both public and API origins so active remote aliases are never misclassified as orphans.
- Enforce API version compatibility checks and preflight extension checks using server-advertised capabilities, expanding support for WPS (`.wps`/`.et`/`.dps`), `.ofd`, `.caj`, `.jfif`, Adobe (`.psd`/`.ai`/`.eps`), and Autodesk/CAD (`.dwg`/`.dxf`/`.rvt`/`.stp`) formats.
- Surface pending upload/rename recovery tasks in Hub, auto-handshake on Hub open when remote server is configured, and support two-step retry-to-settings status pill UX.

## [1.2.3] - 2026-11-14

### Remote Trash batch actions, thumbnails & unified file-row metadata
- Add constant multi-select with `Shift+click` range selection, batch restore, batch delete, and empty-trash actions (with automatic 404 fallback for older servers).
- Refactor `RemoteTrashModal` onto the shared `fileActionRow` component with authenticated server thumbnails and `ImageLightboxModal` full-size preview.
- Unify secondary metadata across all Hub file lists (`fileMetaItem` with clean wireframe icons + concise text).

## [1.2.2] - 2026-11-13

### Single-page settings & responsive layout
- Flatten all plugin settings onto a single unified page with aligned emoji headings and setting row icons.
- Refine the About card with a balanced 3×2 metadata grid displaying both plugin and connected server versions.
- Fix responsive layout using CSS container queries (`@container`) so wide descriptions and narrow stacked controls align cleanly at any window or modal width.

## [1.2.1] - 2026-11-13

### Settings home & Hub UI polish
- Align Settings Home group headings with native Obsidian typography and add unique emoji section icons.
- Add quick-action accent rows for File Master Hub and operation/debug logs, plus an understated About footer card under the `🏷️ 关于` heading.
- Refine Hub modal spacing, hover feedback, and connection status pill styling.

## [1.2.0] - 2026-11-13

### Preview dialog & gallery list polish
- Add a direct rename button next to the remote file title in the image preview dialog, launching `RemoteRenameModal` focused on the current file and returning to the preview when done or cancelled.
- Move the remote file path into the Properties card and remove the redundant source row for server previews.
- Group deletion protection and danger zone inside a unified panel card with clearer protection and recycle-bin descriptions.
- Move the locked status indicator in list view from the small thumbnail to the right-side action group alongside insert and copy.
- Unify note reference, rename preview, and health-check lists into a two-level note and per-link hover-preview component without closing the active modal.

## [1.1.9] - 2026-11-13

### Remote gallery card & list polish
- Display file size and hits count with a subtle dot separator and eye icon in both grid cards and list rows.
- Refine filename and metadata typography, spacing, and card hover feedback so thumbnails stay the primary focus.
- Move insert and copy action buttons onto the top-right corner of grid card thumbnails with frosted-glass styling, while keeping list row actions right-aligned and optically flush.

## [1.1.8] - 2026-11-13

### Correct pagination with older servers
- Fix file browsers displaying the entire catalog when a running server ignores pagination parameters.
- Normalize full-catalog responses in the shared client: apply search, directory/type filters, and sorting before selecting the requested 20 files.
- Use the same filtering and sorting implementation for local gallery queries and client-side pagination.
- Keep Hub, sidebar, and server-file renaming on the selected page, with correct totals, directory filters, distinct next/previous pages, and the final partial page.
- Preserve native server pagination without slicing pages twice, and keep full-list access for attachment scans.
- Add regression coverage using a 1,024-file response through the actual client and browser handlers.
- Older servers still transfer the full catalog on each request; update the server to enable pagination over the network.

## [1.1.7] - 2026-11-13

### Faster browsing and renaming
- Load the latest 20 images when opening server-file renaming, then request only the selected page.
- Share server pagination between the Hub and sidebar, with search, directory/type filters, and sorting applied across the complete server catalog.
- Put pagination outside the scrolling file list, beside Cancel and Preview changes; wrap the footer on narrow screens.
- Preserve filename drafts when changing pages and offer retry controls when a request fails.
- Find referencing notes during rename preview instead of scanning the vault whenever the file list opens or changes.
- Reuse preview results when applying a rename, checking related notes and notes added or changed since preview. Recover interrupted operations without renaming the server file twice.

### More reliable attachments and links
- Validate the original note, editor, selection, and content before inserting paste/drop uploads or gallery links; preserve edits made while an upload dialog is open.
- Use server-provided original/WebP URLs and the shared link rewriter when copying a note for publishing or copying an image link. Preserve URL parameters and fragments, honor custom prefixes and aliases, and leave unrelated links unchanged.
- Remove hard-coded legacy WebP paths and duplicate editor-insertion logic.
- Correct code-fence handling and remove unsafe metadata-only shortcuts when checking attachment references.
- Share HEIC preview requests and release cached preview resources on eviction or plugin unload.
- Add regression coverage for actual paste/drop and copy entry points, server pagination, rename preview reuse, concurrent note edits, and recovery.
- Validate with 163 passing plugin tests, check wide/narrow layouts in an isolated browser, and rebuild/package the distributed plugin.

## [1.1.6] - 2026-11-13

### A consistent file browser
- Share the same two-row toolbar, filters, sorting, and link preferences between the Hub and sidebar.
- Add multi-select directory trees and file-type filters, with sorting by upload time, size, name, or views in either direction.
- Keep the Hub window height steady while filtering and scroll results within the window.
- Keep card heights consistent in multi-column layouts and let single-column previews follow image proportions.
- Refine list spacing, borders, button colors, dropdown alignment, and narrow-screen controls across light and dark themes.

### Simpler attachment defaults
- Move the default browsing link choice (original or WebP) into settings, removing duplicate browser controls and statistics.
- Remove the redundant "Ask each time" naming option: filenames remain editable before saving in either naming mode.
- Migrate the retired naming option to "Keep filename" and clarify the setting in English and Chinese.
- Remove the image canvas hover tooltip while retaining accessible interaction instructions.

## [1.1.5] - 2026-11-12

### Safer duplicate cleanup
- Recheck both the retained and redundant attachments before updating note links, then verify their contents again before deletion.
- Keep files when their contents change or an ambiguous same-name reference remains; report skipped files instead of removing them.
- Send the expected attachment hash with remote deletion requests so the updated server can reject files changed during cleanup.
- Match complete remote URLs when updating links, preserving queries and avoiding unrelated hosts or longer filenames.

### Defaults and consistency
- Classify Obsidian Bases as notes so default orphan cleanup does not select `.base` files.
- Use `http://localhost:3210` for new installations and empty-address fallbacks, while preserving existing server addresses.
- Share the exact URL rewrite helper between duplicate cleanup and remote renaming.
- Validate with 134 automated tests and rebuild the release bundle.

## [1.1.4] - 2026-11-12

### Remote asset rename & link synchronization
- Add a two-step server rename workflow with editable filename stems, locked extensions, conflict checks, thumbnails, and affected-note previews.
- Rename remote assets and atomically update Markdown, Canvas, and Excalidraw vault links against latest contents.
- Persist pending rename operations in a recovery journal so interrupted or partially completed link updates can resume cleanly.

### Unified references & native hover preview
- Unify attachment and document rows across upload, duplicate, orphan, health, analytics, and rename workflows.
- Count actual reference occurrences, include legacy server aliases, and display consistent reference badges and note actions.
- Add native note hover previews above modal dialogs, with source-line positioning for broken-link results and a clear preview hint in reference dialogs.

### Hub & gallery refinement
- Rename quick panel and its entry points to File Master Hub.
- Refine gallery list and card layouts, left-align names and sizes, and use compact, borderless insert/copy controls.
- Improve preview inspector alignment, link-copy columns, timestamps, property typography, and deletion-protection controls.
- Add bilingual retention notices for old URLs and reminders to update external blog references.

## [1.1.3] - 2026-11-11

### CSS performance optimizations
- Remove `:has` selector from modal chrome rules to eliminate selector invalidation warnings and improve rendering performance.
- Handle empty modal header and title hiding directly via element state and DOM checks.

## [1.1.2] - 2026-11-11

### Obsidian review compliance & styling fixes
- Remove `display: contents` in gallery list view to maintain full compatibility across Obsidian versions.
- Eliminate all `!important` declarations by increasing selector specificity across modal and input components.
- Remove broad universal selector `*` on modal root to prevent broad selector performance warnings.
- Exclude standalone release zip package from GitHub Release assets to adhere strictly to Obsidian release standards (`main.js`, `manifest.json`, `styles.css`).

## [1.1.1] - 2026-11-11

### Vault overview & analytics dashboard
- Restructure top summary into 4 evenly aligned count cards: Notes, Images, Other Attachments, and Total Assets.
- Streamline storage footprint module with clear local vs remote metrics and remove redundant dual-track progress bar.
- Redesign health recommendations with clean transparent background and bold/colored highlights on key metrics.
- Compact attachment filter buttons to 20px pills, remove redundant format badges, enable click-to-copy pure filename, and add WebP hover preview.

### Markdown report generation & audit
- Enhance exported Markdown report readability with section dividers (`---`) and structured whitespace hierarchy.
- Refine Top 20 High-Footprint Attachments table with compact location badges (`💻 本地` / `☁️ 远程`) and non-breaking image embeds (`<img width="80" />` for remote images, escaped `![[path\|80]]` for local images).
- Upgrade all report generators to create unique timestamped snapshots (`*_YYYY-MM-DD_HHmmss.md`) without overwriting previous exports.
- Reinforce exclusion verification to ensure auto-generated reports are excluded from note counts, orphan scans, and duplicate checks.

## [1.1.0] - 2026-11-11

### Hub and navigation
- Present the Hub as File Master, with compact cards grouped into current-file, vault, remote-server, and other actions.
- Remove descriptive card text, clarify action names, and retain the full “Copy current note text with WebP links” action.
- Use one modal framework with the module title and close button on the same row, compact step badges, and footer cancellation or confirmation actions.
- Keep Hub child modules inside the same modal instead of closing and immediately opening another overlay.
- Replace timed close suppression with a shared navigation lifecycle and coalesce sidebar initialization to avoid competing first-open requests.
- Open the server gallery as a modal on mobile while retaining the docked sidebar on desktop.

### Gallery and image preview
- Share gallery state, filtering, sorting, pagination, link generation, and toolbar components between the sidebar and modal.
- Align folder and type filters, view controls, and insertion-format options; simplify file rows by removing dates.
- Make filenames and thumbnails open previews, and keep insertion and copying actions compact and consistently styled.
- Use subdued neutral image-action buttons and a single Obsidian tooltip source instead of overlapping native and host tooltips.
- Adapt image previews to the plugin host with responsive layouts, left-aligned properties, and compact original/WebP link actions.
- Add wheel and pinch zoom, image dragging, fit-to-window controls, and preview lifecycle cleanup.
- Capture the intended note and selection before browsing; reject insertion if the target closes or its content changes unexpectedly.

### Recycle bin and scanning
- Add a server recycle-bin entry to the Hub with file previews, restoration, and confirmed permanent deletion.
- Leave excluded folders empty by default and show exclusion reminders only when folders are configured.
- Hide step indicators for empty attachment and scan-result pages.
- Preserve file-protection and reference checks during cleanup operations.

### Documentation and compatibility
- Simplify settings and provide focused Chinese and English user guides with separate development and release instructions.
- Use 1.1.0 for Obsidian release metadata and tags, while displaying 1.1 in the plugin UI. Require server 1.1 or later and accept two-part versions during the compatibility handshake.
- Keep the Obsidian minimum host version separate from the server compatibility requirement.
- Rebuild main.js and package main.js, manifest.json, and styles.css together.
- Validate with 100 automated tests and simulated-host responsive checks. Actual iOS/Android acceptance testing is not implied by these checks.

## [1.0.7] - 2026-11-10
- Expand incoming attachment modal dialog layout to fill window width naturally without blank right margins.
- Support server v1.0.1 smart resolution-aware and aspect-ratio-adaptive watermarking on 4K, portrait, and mobile screenshot assets.
- Full end-to-end compatibility verification with Apple HEIC/HEIF transcode pipelines.

## [1.0.6] - 2026-11-10
- Build explicit ESM sources with esbuild while keeping the single CommonJS Obsidian entry and three release assets.
- Replace plugin inheritance layers with ordinary operation modules and a direct Obsidian Plugin subclass.
- Verify behavior through public test exports and release loading; rebuild and test in release CI.
- Unify note and batch migrations, preserve concurrent note edits, and verify local content and references before deletion.
- Index references once per operation and group upload/download link changes by affected document.
- Retry transient transfer failures; support cancellation, unfinished-item retries, and recovery of the most recent upload after restart.
- Share gallery rendering with 60-item pagination and server-provided thumbnails; verify downloaded bytes before writing.
- Establish the pre-upgrade baseline for the batch reliability and scalability improvements.

## [1.0.3] - 2026-11-08
- Added native **Excalidraw drawing attachments support**:
  - Robust Excalidraw drawing detection across `.excalidraw.md`, `.excalidraw`, and renamed `.md` files.
  - Native hyperlinking syntax in `## Embedded Files`: bare URLs (`fileId: url`) without markdown brackets to prevent parser grey boxes.
  - Full bidirectional link rewriting for local upload, remote download, and duplicate file merges.
  - Active Excalidraw view reload protection to avoid in-memory autosave overwrite.
- Enhanced **Batch Cloud Migration & Active Note Upload UX**:
  - In-modal result persistence: upload completion details remain visible in the modal window with thumbnails, paths, sizes, and copy URL buttons.
  - Root directory report generation: added `exportBatchMigrateReportToRoot` to output `Batch_Migrate_Report_YYYY-MM-DD.md`.
  - Removed duplicate fleeting top-right completion notice.

## [0.2.5] - 2026-10-30
- Reworked the Obsidian settings navigation and About page around native setting rows, consistent typography, and bilingual copy.
- Improved the remote asset gallery, preview actions, and language changes when following Obsidian.
- Raised the minimum compatible server version to `0.1.4`; the initial `0.1.0` server did not expose the required version endpoint.

## [0.2.0] - 2026-10-29
- Added **🖼️ Remote Asset Gallery & Media Album (远端图床媒体相册与资产库)**: Browse, filter by date/type, search, preview (Lightbox), copy Raw/WebP/Markdown links, and 1-click insert into active note at cursor.
- Added **📌 Persistent Remote Gallery Sidebar View (侧边栏常驻媒体画廊)**: Native Obsidian `ItemView` docked in right sidebar for continuous browsing and writing.
- Added **🔗 Vault Link Health Check (404 & Dangling Links)** wizard and report export.
- Added **🏆 Vault Wrapped & Storage Analytics Dashboard** and report export.
- Added **Real-time Scan Progress Bar & Cancel Button** across vault governance wizards.
- Added **In-Modal Result UX & Instant Deduplication**: Probe-first zero-payload upload notification and in-modal copyable URLs.
- Added **Remote Server Verification Gating**: Hide remote menus and commands when remote server is disabled or unverified.
- Added **Active Note Header Menu & Actions**: Migrate local attachments to cloud, download remote attachments back to local vault, and copy note with public WebP links.
- Added **Bilingual UI Switch (`简体中文` / `English`)** in plugin settings with automatic Obsidian language detection.
- Modularized plugin source code under `src/` with automated build (`npm run build`) and unit test suite (`npm test`).
