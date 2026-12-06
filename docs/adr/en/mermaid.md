---
genre: "Mermaid renderer"
slug: "mermaid"
---

# Mermaid renderer

## ADR-001 Drop line-based regular expressions and put a zero-dependency in-house pipeline (lexer / parser / AST / layout / svg) in a new module

- id: ADR-001
- status: accepted
- source: 内包mermaidレンダラ D-001
- Background: The existing state-diagram rendering used regular expressions anchored at the end of the line, so a single line such as `A --> B: label` made the whole diagram impossible to draw.
- Decision: Add `mermaid.js` and split it into five stages: lexical analysis, recursive descent, AST, layout, and SVG generation. Delete the old state-diagram functions in `render.js`.
- Reason: Extending regular expressions breaks down on transition labels and nested composite states. With lexical analysis, a label can be sliced raw up to the end of the line, and `--` / `-->` / `:` / `{}` inside a label are treated plainly as characters.
- Impact: The state-diagram rendering code is consolidated into one file, and node-layer tests (stub DOM) became possible. On the other hand, over 700 new lines became maintenance burden, and layout breakage began to surface in a form that tests can detect mechanically (it actually took four rounds).

## ADR-002 Limit the scope to a subset of `stateDiagram-v2`, and for out-of-scope syntax fall back to showing the whole diagram as source

- id: ADR-002
- status: accepted
- source: 内包mermaidレンダラ D-002
- Background: Drawing even `note` / `classDef` / concurrent states (`--`) would bloat the implementation, and partial support yields diagrams that "look drawn but are missing something".
- Decision: Draw up to transition labels and composite states (`state X { }`, `state "L" as id { }`). A diagram that contains out-of-scope syntax is left whole as raw source.
- Reason: Making it clear that something cannot be drawn causes fewer misreadings by users than drawing it halfway. A subset can be fully implemented with zero dependencies.
- Impact: Detection of unsupported syntax (the lexer's `ERROR`) becomes the sole point that decides whether drawing is possible, and the spec's "non-goals" correspond one-to-one with the implementation. Conversely, every time the supported range is widened, both unsupported-syntax detection and layout must be reviewed.

## ADR-003 The parse-failure note goes only on "diagrams recognized as state diagrams": a single line `未対応の Mermaid 記法です（N 行目）` placed right before the `<pre>`

- id: ADR-003
- status: accepted
- source: 内包mermaidレンダラ D-003
- Background: Failing silently leaves the user without a reason. Drawing an error box inside the diagram breaks the flow of the body.
- Decision: The note is a one-line `<p>` in the body. It applies only to state-diagram parse failures, and is not attached to a failed flowchart or to a diagram that is not a state diagram. The line number is 1-based within the code block.
- Reason: Adding only the reason without erasing the source keeps the input clean on re-rendering as well (the note sits outside the `<pre>`). The target was narrowed so as not to change the existing flowchart behavior.
- Impact: The note wording and the basis of "line N" become subjects of the README and the spec. Until the final round, the descriptions of "the line number is relative to the block" and "how to handle zero states plus unsupported syntax" remained ambiguous.

## ADR-004 Add no runtime dependencies (no CDN, no added npm packages, and no mermaid source brought in), and do not change the CSP

- id: ADR-004
- status: accepted
- source: 内包mermaidレンダラ D-004
- Background: The extension runs with `script-src 'self'`, and adding an external script would change the premises of permissions and distribution.
- Decision: Leave the CSP and permissions in `manifest.json` as they are, and only add the new module to the `js` array.
- Reason: Avoiding growth in dependencies and size is the premise of this extension. There is also no need this time to track the upstream specification.
- Impact: Differences from upstream (inline handling of `%%`, id scoping of composite states, id character set) remain as limitations with the spec unconfirmed. The work of writing the limitations in the README was left unresolved.

## ADR-005 Make the return-value contract three values, `{ svg }` / `{ line }` / `null`, mapping the kind of failure onto the caller's branches

- id: ADR-005
- status: accepted
- source: 内包mermaidレンダラ D-005
- Background: If the caller cannot distinguish "drawn", "cannot be drawn but should be annotated", and "not a target at all", it cannot decide when to show the note.
- Decision: `{ svg }` for SVG, `{ line }` for a state-diagram parse failure, and `null` for anything that is not a state diagram. `renderMermaid` calls this after trying flowcharts.
- Reason: Folding the fallback decision into a single line number keeps note generation and duplicate suppression in one place on the caller side.
- Impact: Exceptions are outside the contract, so exceeding the depth limit also had to be converted into `{ line }` (a defensive depth limit). Ultimately, together with a per-diagram try/catch in `renderMermaid`, it became a structure where "one diagram's failure does not stop the body".
