---
genre: "Testing"
slug: "testing"
---

# Testing

## ADR-001 Tests use generic subject matter only. The node layer calls rendering functions directly with a stub DOM, and e2e runs the real path from a Markdown fence

- id: ADR-001
- status: accepted
- source: 内包mermaidレンダラ D-006
- Background: With e2e alone, the whole suite is skipped when Chrome is absent and stays green with 0 cases. Assembling the DOM by hand leaves the fence-to-render connection unverified.
- Decision: `test/mermaid.test.mjs` installs a minimal stub of `window` / `createElementNS` and calls the functions directly. e2e runs one case through the real `render` → `sanitize` → `renderMermaid` path. Real READMEs are not used as subject matter.
- Reason: Parser line numbers, fallbacks, and the depth limit can be verified without Chrome. One real-path case also catches regressions in the markup changes.
- Impact: From now on, a fix is standardly one unit of work of "unit + e2e + confirmed red → green" (node 45 → 59 cases, DOM 98 → 109 cases).

## ADR-002 DOM tests are split into one scenario per page (`?case=`), and Blob reads are removed from the fixtures

- id: ADR-002
- status: accepted
- source: 削除時のreadmeフォールバック D-006
- Background: A newly added DOM test was unstable and turned `npm test` red, and one case's timeout cascaded into later cases. The `text()` of the `File` returned by `FakeFile.getFile()` stalled for 600 to 2000 ms under virtual time, exceeding the 2000 ms wait and the 8000 ms page budget.
- Decision: Run exactly one scenario via `refresh.html?case=<name>`, and make `FakeFile.getFile()` return `{ text: async () => this.text }`. After a click, wait for the body and the `file` parameter to hold at the same time, and set `--virtual-time-budget` to 20000.
- Reason: Removing the two non-deterministic factors, shared state and Blob reads, confines a failure to one case and makes root-causing mechanical.
- Impact: `REQUIRE_DOM=1 npm test` passed 6 times in a row with unit 63 / DOM 122 / 0 failed. Mutation tests confirmed that removing the `dropDir` condition or the `showMissingOpenFile` call fails only the corresponding cases.
