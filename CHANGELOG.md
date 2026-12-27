# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).
Bump `version` in both `manifest.json` and `package.json` when cutting a release.

## [Unreleased]

## [1.6.2] - 2026-12-27

### Added

- Mermaid flowcharts draw edge labels, dotted and thick links, chained links (`A --> B --> C`), `A & B`, invisible links (`~~~`), `<br/>` in labels, and circle, double-circle, stadium, subroutine, cylinder, hexagon, and diamond nodes.

### Changed

- A wide flowchart scrolls sideways instead of shrinking until its text is unreadable.
- A flowchart with more than 500 edges stays as source.

### Fixed

- Mermaid flowcharts are laid out by their edges, from the top left to the bottom right, instead of in one line in source order. Branches, joins, and cycles no longer draw arrows through other nodes.
- Quotes around flowchart node labels are no longer shown.
- `RL` and `BT` flowcharts run in their own direction, and `---` links have no arrowhead.

## [1.6.1] - 2026-12-26

### Fixed

- Long state and flowchart node labels in Mermaid diagrams wrap inside their box and are shown in full. State labels used to be cut with `…`, and flowchart labels were cut at 24 characters without any mark and could run past their fixed-width box.
- A `file://` Markdown page without headings whose URL contains a bare `%` (for example `100%.md`) no longer stops setting up halfway: opening files from the sidebar, tree refresh, scroll restore, and keyboard focus work there again.

## [1.6.0] - 2026-12-13

### Added

- Fenced code blocks with a supported language tag (for example `kotlin`, `javascript`, `xml`, `json`) are syntax-highlighted after sanitization using a small built-in highlighter (no third-party runtime or npm dependency); blocks without a tag, unknown languages, and `mermaid` fences are left plain.

## [1.5.0] - 2026-12-06

### Added

- The folder tree follows the folder on disk: Markdown files and folders created, renamed, or deleted outside Chrome appear without a reload. Already loaded levels are read again whenever the page or tab regains focus, and Chrome versions with `FileSystemObserver` also report changes while the page stays in front. Folders that send no change events (for example network shares) still update on focus.
- A `file://` Markdown page that cannot be loaded because the file does not exist (a mistyped path, or the open file was deleted and the page reloaded) opens the viewer instead of Chrome's error page. It names the missing path and shows the saved folder that should contain it, with the missing file's existing folders expanded, plus the saved folders list, so another file can be picked. Going back shows Chrome's error page once instead of redirecting again (this version is where that recovery first appears).

### Changed

- The extension now declares the `webNavigation` permission. It is used only to notice those failed `file://` navigations (Chrome lists it as "Read your browsing history"); other navigations are ignored, and no network request is made.

### Fixed

- In the viewer, a file that is removed while it is open is reported as an error naming its path instead of silently opening another file (such as README).

## [1.4.1] - 2026-12-04

### Added

- Mermaid `stateDiagram` / `stateDiagram-v2` diagrams render as SVG (states, `state "Label" as id`, `id : Label`, `direction`, `-->` transitions including the `[*]` start and end markers, and composite `state X { ... }` blocks).

### Fixed

- State-diagram transitions with a label render as SVG instead of falling back to the raw source.
- Unsupported state-diagram syntax (`note`, `classDef`, concurrent `--`, and anything else outside this subset) keeps the source and shows `未対応の Mermaid 記法です（N 行目）` before it.

## [1.4.0] - 2026-12-03

### Added

- The reader takes keyboard focus when a file loads, so the arrow keys, Page Up/Down, Space, and Home/End scroll the document. Opening a file with the pointer moves focus to the reader; opening it from the tree with the keyboard leaves focus on the tree so Enter can keep walking files.

## [1.3.4] - 2026-12-01

### Fixed

- Underscores inside identifiers such as `snake_case` are no longer treated as italic emphasis in plain text.

## [1.3.3] - 2026-11-29

### Added

- Single-line raw HTML `<img>` tags with folder-relative `src` are rendered (as in many translated documentation repos). Only `src`, `alt`, `title`, and `width` are kept; `width` accepts positive integers with optional `px` or `%`.

### Fixed

- Mermaid flowcharts on one page no longer reuse the same SVG marker `id` for every diagram.

## [1.3.2] - 2026-11-28

### Fixed

- In-page anchor links and the browser back button restore the previous scroll position in the reader (viewer and `file://` Markdown pages), including when moving back to another file in the folder viewer.

## [1.3.1] - 2026-11-26

### Fixed

- Forgetting a folder clears it as the last-opened folder when it was still remembered that way, so reloading the extension no longer reopens and saves it again.

## [1.3.0] - 2026-11-24

### Added

- The folder tree pane can be resized by dragging the border between the pane and the document, or with the arrow keys while the border is focused. Double-clicking the border restores the default width, and the width is remembered across navigations.

## [1.2.5] - 2026-11-23

### Added

- `CHANGELOG.md` to track changes between releases.

### Fixed

- Ordered lists keep their numbering when an item spans several lines or contains a nested list; previously every item restarted at 1.
- Ordered lists that start above 1 (for example, after a heading in the middle of a numbered list) keep their start number.
- Nested lists render as nested instead of being flattened into the surrounding text.

## [1.2.4] - 2026-11-22

### Changed

- The generated table of contents starts collapsed.
- The viewer can be opened for any `file://` page, not only `.md` / `.mdown` / `.markdown` URLs.
- README lists strikethrough and the `<details>` / `<summary>` and HTML comment exceptions to HTML escaping.

## [1.2.3] - 2026-11-19

### Security

- Images may only point inside the document's folder; remote and protocol-relative images render as links, so opening a file makes no network request.
- Links use an allowlist of schemes (relative, http(s), `mailto`, `tel`).
- The sanitizer allows attributes per element, and nesting of `<details>` and blockquotes is capped at 32 levels.
- The sidebar iframe requires a nonce plus type, origin and source checks before the content script navigates.
- The extension CSP is pinned to `script-src 'self'; object-src 'none'`.

### Added

- Headless-Chrome DOM tests for the sanitizer and the content script, run by `npm test`.
- `npm run verify-package` fails a release when `dist/` drifts from the working tree.

## [1.2.2] - 2026-11-19

### Changed

- The saved folders list is collapsible.
- The start page explains why the containing folder must be picked when saving.

## [1.2.1] - 2026-11-15

### Added

- `npm run package` builds the Chrome Web Store ZIP.
- Chrome Web Store listing icon and screenshots.

### Changed

- Saved folders show their `file://` paths, and the folder picker is gone.
- Minimum Chrome version is 88, the Chrome Web Store minimum for Manifest V3.

### Fixed

- Mermaid flowcharts render again, with a corrected layout.

### Removed

- The `unlimitedStorage` permission.

## [1.2.0] - 2026-11-11

### Added

- Multiple folders can be saved and reopened from a start page shown by the popup.
- `<details>` / `<summary>` blocks render as collapsible sections.
- Scroll position in a Markdown file is kept across reloads.
- `README.md` is shown by default on first open.

### Changed

- Folders are scanned lazily; Refresh reads only the top level.
- HTML comments are hidden in rendered Markdown.
- Wider line spacing and no maximum width for the document body.

## [1.1.0] - 2026-11-11

### Added

- Setext headings and unique heading ids for the table of contents.
- One-click "Grant access" flow for expired folder permissions.
- PNG extension icons.

### Fixed

- Emphasis no longer corrupts URLs, code spans or link targets.
- Horizontal rules, tables and setext headings are no longer swallowed by a preceding paragraph.
- Folder expand/collapse state is kept when opening a file.
- Links such as `100%.md` no longer break the whole document.

### Security

- `javascript:`, `vbscript:`, `data:` and `file:` URLs are dropped at render time.

### Removed

- The unused `storage` permission.

## [1.0.0] - 2026-11-11

### Added

- Initial release: browse Markdown files under a selected folder with a folder tree, file filter, table of contents, relative links and images, and a built-in Mermaid flowchart subset renderer.

[Unreleased]: https://github.com/ichylinux/markdown-folder-viewer/compare/v1.6.2...HEAD
[1.6.2]: https://github.com/ichylinux/markdown-folder-viewer/compare/v1.6.1...v1.6.2
[1.6.1]: https://github.com/ichylinux/markdown-folder-viewer/compare/v1.6.0...v1.6.1
[1.6.0]: https://github.com/ichylinux/markdown-folder-viewer/compare/v1.5.0...v1.6.0
[1.5.0]: https://github.com/ichylinux/markdown-folder-viewer/compare/v1.4.1...v1.5.0
[1.4.1]: https://github.com/ichylinux/markdown-folder-viewer/compare/v1.4.0...v1.4.1
[1.4.0]: https://github.com/ichylinux/markdown-folder-viewer/compare/v1.3.4...v1.4.0
[1.3.4]: https://github.com/ichylinux/markdown-folder-viewer/compare/v1.3.3...v1.3.4
[1.3.3]: https://github.com/ichylinux/markdown-folder-viewer/compare/v1.3.2...v1.3.3
[1.3.2]: https://github.com/ichylinux/markdown-folder-viewer/compare/v1.3.1...v1.3.2
[1.3.1]: https://github.com/ichylinux/markdown-folder-viewer/compare/v1.3.0...v1.3.1
[1.3.0]: https://github.com/ichylinux/markdown-folder-viewer/compare/v1.2.5...v1.3.0
[1.2.5]: https://github.com/ichylinux/markdown-folder-viewer/compare/f8aea36...v1.2.5
