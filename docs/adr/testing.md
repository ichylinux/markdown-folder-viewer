---
genre: "テスト"
slug: "testing"
---

# テスト

## ADR-001 テストは汎用題材のみ。node 層はスタブ DOM で描画関数を直接呼び、e2e は Markdown フェンスからの実経路を通す

- id: ADR-001
- status: accepted
- source: 内包mermaidレンダラ D-006
- 背景: e2e だけだと Chrome 不在時に全体が skip されて緑のまま 0 ケースになる。DOM を手で組み立てるとフェンス→描画の接続が無検証になる。
- 決定: `test/mermaid.test.mjs` で `window` / `createElementNS` の最小スタブを当てて直接呼ぶ。e2e は `render` → `sanitize` → `renderMermaid` の実経路を1ケース通す。実在の README は題材にしない。
- 理由: パーサの行番号・フォールバック・深さ上限は Chrome なしで検証できる。実経路を1本通せばマークアップ変更の退行も捕まる。
- 影響: 以後の修正は「unit + e2e + 赤→緑の確認」が標準作業単位になった（node 45 → 59 件、DOM 98 → 109 ケース）。

## ADR-002 DOM テストは1ページ1シナリオ（`?case=`）に分離し、フィクスチャから Blob 読みを外す

- id: ADR-002
- status: accepted
- source: 削除時のreadmeフォールバック D-006
- 背景: 追加した DOM テストが不安定で `npm test` が赤になり、1ケースの時間切れが後続ケースへ連鎖していた。`FakeFile.getFile()` が返す `File` の `text()` が仮想時間下で 600〜2000ms 空き、2000ms の待ち合わせと 8000ms のページ予算を超えていた。
- 決定: シナリオを `refresh.html?case=<name>` で1つだけ実行し、`FakeFile.getFile()` は `{ text: async () => this.text }` を返す。クリック後は本文と `file` パラメータの同時成立を待ち、`--virtual-time-budget` を 20000 にする。
- 理由: 状態共有と Blob 読みという2つの非決定要因を消せば、失敗が1ケースに閉じ、原因の切り分けが機械的にできる。
- 影響: `REQUIRE_DOM=1 npm test` が 6 回連続で unit 63 / DOM 122 / 0 failed。変異テストで `dropDir` 条件や `showMissingOpenFile` 呼び出しを削ると該当ケースだけが落ちることを確認した。

