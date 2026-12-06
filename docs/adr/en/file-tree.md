---
genre: "Folder tree"
slug: "file-tree"
---

# Folder tree

## ADR-001 On deletion, do not fall back to a README; always show an error with the reason

- id: ADR-001
- status: accepted
- source: 削除時のreadmeフォールバック D-001
- Background: The original plan was, when the displayed file disappeared, to walk up from the same folder, open the first README found, and show an error with the reason if none existed. At the early gate the judgment changed to "stating that the file is gone is clearer than silently switching to another file", which replaced the search scope and the answer for when there is no README.
- Decision: When the displayed .md has disappeared from disk, do not look for a README; show `File not found: <path> is no longer in this folder.` using the existing error display.
- Reason: If the display silently changes to another file, the user cannot read why. Stating the fact that it is gone causes fewer misunderstandings.
- Impact: No README-search code is added. The body of the normal viewer switches to the error, `#document` becomes hidden, and the heading stays the existing `Something went wrong`. Not switching to a README is fixed by a DOM test.

## ADR-002 The `file` in the address bar stays as the deleted path

- id: ADR-002
- status: accepted
- source: 削除時のreadmeフォールバック D-002
- Background: Under the option of moving the display to another file, the URL's `file` would also have had to be rewritten to that file. Once the decision not to change the display target was made, the question of what to do with the URL remained.
- Decision: When switching to the error, change neither `history` nor `location`. `file` keeps pointing at the vanished path.
- Reason: Keep the screen's target and the URL consistent, so the user can check and recover the original path.
- Impact: Reload and sharing behave as before. It was measured by test that `replaceState` / `pushState` are not called.

## ADR-003 Scope is limited to the normal (non-embedded) viewer

- id: ADR-003
- status: accepted
- source: 削除時のreadmeフォールバック D-003
- Background: Even in the embedded pane, when the host .md disappears, `revealHostFile()` fails and shows an unrelated message saying "not in the saved folders".
- Decision: Apply only when the file displayed in the normal viewer disappears. Neither the wording nor the behavior of the embedded pane changes.
- Reason: The embedded pane's message concerns a separate matter, the folder not being saved, and is not touched this time.
- Impact: The embedded pane is excluded by an early return, and the test asserts "`page` unchanged, `#locationNote` unchanged, no new error shown". `page.js` is not changed.

## ADR-004 Do not add a deletion-specific notification (toast, banner, or dialog)

- id: ADR-004
- status: accepted
- source: 削除時のreadmeフォールバック D-004
- Background: As a way to tell the user about the deletion, there was a proposal to show a notification separate from the error body.
- Decision: Show no dedicated notification; convey it through the error display alone.
- Reason: The error body suffices to explain the deletion, and layering a notification on top would say the same thing twice.
- Impact: No notification UI or tests are added. Apart from the error, there is no other cue that something was deleted.

## ADR-005 Treat a folder read failure as a deletion only for `NotFoundError`

- id: ADR-005
- status: accepted
- source: 削除時のreadmeフォールバック D-005
- Background: The rescan treated a failed listing as "no longer exists" without checking the exception type, and dropped everything under it from `fileMap`. As a result, even for `NotReadableError` (transient failures, network shares, revoked permissions, locks), a regression crept in where the displayed body or a row in the tree disappeared. It was pointed out twice in review.
- Decision: A `listDir` failure triggers `dropDir` only for `NotFoundError`. Otherwise both the tree and the body are kept. The body becomes an error only when `findHandle` has confirmed that it does not exist.
- Reason: Being unreadable and being absent are different things, and mistaking a transient failure for a deletion interrupts the user's reading.
- Impact: An existence check now precedes the error decision, and `activePath` / hidden / `fileMap` are rechecked after an await. On the other hand, a behavior change was introduced where a stale tree remains even for permanent read failures such as `NotAllowedError`, which was not decided at the early gate.
