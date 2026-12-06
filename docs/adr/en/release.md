---
genre: "Release"
slug: "release"
---

# Release

## ADR-001 The version is `1.4.1` (patch)

- id: ADR-001
- status: accepted
- source: リリース準備 D-001
- Background: The uncommitted changes were the Mermaid state-diagram subset (adding composite states and fixing transition-label rendering), mixing a new feature and a fix. `package.json` and `manifest.json` were at `1.4.0`.
- Decision: Release as `1.4.1`.
- Reason: The change is confined to one feature, and the version can be fixed without breaking the existing release convention (feature commit + `Release X.Y.Z`).
- Impact: The `version` in `package.json` / `manifest.json`, the version heading and comparison links in the CHANGELOG, the tag `v1.4.1`, and the zip name `markdown-folder-viewer-1.4.1.zip` all line up at `1.4.1`.

## ADR-002 Two commits, the feature and `Release 1.4.1`, with the tag on the Release commit

- id: ADR-002
- status: accepted
- source: リリース準備 D-002
- Background: The existing convention is two commits: `b0f85a0 Render Mermaid state diagrams` → `3bc01a8 Release 1.4.0`. Squashing into one was also a viable option.
- Decision: Two commits, the feature commit (`d4d9741`) and `Release 1.4.1` (`eff3b31`). The annotated tag `v1.4.1` goes on the Release commit.
- Reason: It matches the existing history, and keeps the Release commit's diff to "only the three files CHANGELOG / manifest.json / package.json".
- Impact: The feature commit touches 10 files without moving the version, and the Release commit touches 3 files. The zip is byte-identical to the tree of the Release commit.

## ADR-003 Split the CHANGELOG's 1.4.1 section into `### Added` and `### Fixed`

- id: ADR-003
- status: accepted
- source: リリース準備 D-003
- Background: 1.4.1 contains both composite states (an addition) and the transition-label and unsupported-syntax note (fixes). Listing everything under `### Added` and rewriting it under `### Fixed` were also candidates.
- Decision: Put composite states under `### Added`, and the transition label and note under `### Fixed`. Leave `## [Unreleased]` as an empty heading and place `## [1.4.1] - 2026-12-04` directly below it.
- Reason: Do not mix changes of different kinds under one heading.
- Impact: The comparison links are `v1.4.1...HEAD` for `[Unreleased]` and `v1.4.0...v1.4.1` for `[1.4.1]`. A side effect remains where `### Fixed` looks like a new feature to 1.4.0 users.

## ADR-004 The release consistency test looks at "the commit the tag points to", not HEAD

- id: ADR-004
- status: accepted
- source: リリース準備 D-004
- Background: What changes in a release is the version, the CHANGELOG heading, the comparison links, and where the tag points, but the automated tests covered only the renderer and DOM, so these were guarded only by manual commands.
- Decision: Add `test/release.test.mjs` and verify version agreement, that `## [Unreleased]` is empty and is immediately followed by `## [<version>] - YYYY-MM-DD` (a real date), the endings of the two comparison links, and the versions in `package.json` / `manifest.json` and the CHANGELOG heading at the commit the tag `v<version>` points to. Agreement between the tag and `HEAD` is not required.
- Reason: Requiring the tag to point at `HEAD` makes any commit added after the release fail. In fact, right after this, when the test-addition commit (`5e7c004`) was stacked on top, a design requiring HEAD agreement would have been permanently red. The correctness of a tag should be judged by the contents of the tree it points to.
- Impact: Additional commits after the release do not break the test. On the other hand, moving the tag to a wrong commit still passes as long as the version and heading match (confirmed by mutation testing that moving it to `5e7c004` gives 4 passes).

## ADR-005 A missing tag is skipped by default; it is required only when `REQUIRE_TAG=1`

- id: ADR-005
- status: accepted
- source: リリース準備 D-005
- Background: Always requiring the tag to exist would always fail during work before a release. The repository has no CI, and the place for release judgment is not settled either.
- Decision: Skip when there is no tag, and fail only when `REQUIRE_TAG=1`. Adopt the same opt-in form as `REQUIRE_DOM=1`.
- Reason: It keeps the normal `npm test` green during development, while release verification can make it mandatory locally by setting `REQUIRE_TAG=1`.
- Impact: The default `npm test` alone does not detect a forgotten tag. Until CI is in place, enforcement depends on human operation (handed over as unresolved).

## ADR-006 Do not amend the existing two commits; stack fixes as additional commits

- id: ADR-006
- status: accepted
- source: リリース準備 D-006
- Background: Review pointed out missing tests and an unpushed state. The tag `v1.4.1` already pointed at `eff3b31`.
- Decision: Without amending or rebasing, add `test/release.test.mjs` as `5e7c004`. Do not re-tag.
- Reason: Rewriting the commit the tag points to would change the released contents. Prefer a fix that does not break the consistency of the history.
- Impact: `main` extends one commit beyond `eff3b31`, but the tag stays at `eff3b31`. Because the test is based on the tag, it stays green (paired with D-004).

## ADR-007 The push is a one-time approval limited to `main` and `v1.4.0` / `v1.4.1`

- id: ADR-007
- status: accepted
- source: リリース準備 D-007
- Background: The CHANGELOG comparison links returned 404, and the tags existed only locally. The request went as far as commits; a push had not been instructed.
- Decision: With the user's approval on the spot, run `git push origin main` and `git push origin v1.4.0 v1.4.1`. Do not send `v1.3.1` through `v1.3.4`.
- Reason: The tags must be on the remote for the comparison links to work. Bounding the approval to two tags avoids stepping into the inconsistency of past tag operations.
- Impact: `compare/v1.4.0...v1.4.1` and `compare/v1.4.1...HEAD` return 200. The broken links for `v1.3.1` through `v1.3.4` remain as known issues.

## ADR-008 The version is `1.5.0` (minor)

- id: ADR-008
- status: accepted
- source: リリース準備 D-008
- Background: The unreleased changes since `v1.4.1` are two features: automatic folder-tree refresh, and handling of nonexistent or deleted files. Both are user-visible additions, and the `[Unreleased]` section of the `CHANGELOG` was empty.
- Decision: Release as `1.5.0`.
- Reason: It corresponds to a SemVer minor, and also matches the existing convention (1.3.0 / 1.4.0 were minors accompanied by `### Added`). It was presented as a candidate at the gate and settled in one round trip.
- Impact: `package.json` / `manifest.json`, the `## [1.5.0] - 2026-12-06` heading, the two comparison links, the tag `v1.5.0`, and the zip name `markdown-folder-viewer-1.5.0.zip` all line up at `1.5.0`.

## ADR-009 Stop at the commit and the annotated tag; do not push

- id: ADR-009
- status: accepted
- source: リリース準備 D-009
- Background: The request was "prepare for a version bump", and whether to publish was not instructed.
- Decision: Create one `Release 1.5.0` commit and put the annotated tag `v1.5.0` on that commit. Do not push.
- Reason: The user chose "up to the tag" at the gate. Separating preparation from publication lets the diff be reviewed before publishing.
- Impact: `main` and the tag exist only locally, and the comparison links `compare/v1.4.1...v1.5.0` and `compare/v1.5.0...HEAD` stay 404 until the push. Leave this in the handoff for next time.

## ADR-010 Do not include the low-severity handoff items from the previous RETRO this time

- id: ADR-010
- status: accepted
- source: リリース準備 D-010
- Background: The "first appears" note on the 1.4.1 `### Fixed` and the ref comparison in `verify-package` had been left as low severity.
- Decision: This time, limit the work to the `1.5.0` version bump and the CHANGELOG addition, and defer both.
- Reason: The user chose "do not include" at the gate. The latter would be a change to tooling and tests and would widen this diff.
- Impact: The two items remain in the next handoff. Handoff items from a RETRO do not automatically become the scope of the next release.

## ADR-011 Add "first appears in this version" to a first-appearance feature, and split permission additions into `### Changed`

- id: ADR-011
- status: accepted
- source: リリース準備 D-011
- Background: Last time, the 1.4.1 `### Fixed` made a first-appearance feature read like a fix. This time, the guidance for missing files is a first appearance, and the addition of the `webNavigation` permission also goes into the same version.
- Decision: Append "(this version is where that recovery first appears)" to the end of the guidance's `### Added` item. Split the permission addition into `### Changed`.
- Reason: Stating the first appearance explicitly keeps readers from assuming it worked in the previous version. A permission is a manifest change rather than a user-facing feature, so it is not mixed with the features in `### Added`.
- Impact: The `1.5.0` section becomes three sections: `### Added` (2 items) / `### Changed` (permission) / `### Fixed` (error for a deleted file).

## ADR-012 Do not append to the CHANGELOG's Unreleased

- id: ADR-012
- status: accepted
- source: 削除時のreadmeフォールバック D-008
- Background: The change is a user-visible behavior change, so it would normally go in the CHANGELOG.
- Decision: Do not append it this time.
- Reason: This repository's release procedure requires keeping `## [Unreleased]` empty, and the unit test is consistent with that.
- Impact: The change does not appear in the CHANGELOG until the release. The premise is to write it all together at release time.
