[English](en/README.md)

# ADR 索引

ジャンルと ADR の一覧。状態と所在はこのディレクトリのファイルから作る。手で編集しない。

| ジャンル | ADR | 見出し | 状態 | 所在 |
| --- | --- | --- | --- | --- |
| ADR 翻訳 | [ADR-001](adr-translation.md#adr-001-正典は日本語、英語は翻訳とし、英語版のファイルに注記を付けない) | 正典は日本語、英語は翻訳とし、英語版のファイルに注記を付けない | accepted | adr-translation.md |
| ADR 翻訳 | [ADR-002](adr-translation.md#adr-002-正典言語・翻訳言語・保存先はプロジェクトの設定に持たせる) | 正典言語・翻訳言語・保存先はプロジェクトの設定に持たせる | accepted | adr-translation.md |
| フォルダツリー | [ADR-001](file-tree.md#adr-001-削除時に-readme-へフォールバックせず、常に理由つきエラーを出す) | 削除時に README へフォールバックせず、常に理由つきエラーを出す | accepted | file-tree.md |
| フォルダツリー | [ADR-002](file-tree.md#adr-002-アドレスバーの-file-は削除されたパスのまま残す) | アドレスバーの `file` は削除されたパスのまま残す | accepted | file-tree.md |
| フォルダツリー | [ADR-003](file-tree.md#adr-003-適用範囲は通常ビューア（非埋め込み）だけにする) | 適用範囲は通常ビューア（非埋め込み）だけにする | accepted | file-tree.md |
| フォルダツリー | [ADR-004](file-tree.md#adr-004-削除専用の通知（トースト・バナー・ダイアログ）は足さない) | 削除専用の通知（トースト・バナー・ダイアログ）は足さない | accepted | file-tree.md |
| フォルダツリー | [ADR-005](file-tree.md#adr-005-フォルダ読取の失敗は-notfounderror-のときだけ削除として扱う) | フォルダ読取の失敗は `NotFoundError` のときだけ削除として扱う | accepted | file-tree.md |
| Mermaid レンダラ | [ADR-001](mermaid.md#adr-001-行単位正規表現を捨て、依存ゼロの自前パイプライン（lexer--parser--ast--layout--svg）を新モジュールに置く) | 行単位正規表現を捨て、依存ゼロの自前パイプライン（lexer / parser / AST / layout / svg）を新モジュールに置く | accepted | mermaid.md |
| Mermaid レンダラ | [ADR-002](mermaid.md#adr-002-対象は-statediagram-v2-の部分集合に限定し、範囲外記法は図全体をソース表示へフォールバックする) | 対象は `stateDiagram-v2` の部分集合に限定し、範囲外記法は図全体をソース表示へフォールバックする | accepted | mermaid.md |
| Mermaid レンダラ | [ADR-003](mermaid.md#adr-003-パース失敗の注記は「状態図として認識できた図」にだけ、未対応の-mermaid-記法です（n-行目）-を1行、pre-の直前に置く) | パース失敗の注記は「状態図として認識できた図」にだけ、`未対応の Mermaid 記法です（N 行目）` を1行、`<pre>` の直前に置く | accepted | mermaid.md |
| Mermaid レンダラ | [ADR-004](mermaid.md#adr-004-実行時依存を足さない（cdn・npm-追加なし、mermaid-本体のソースも持ち込まない）、csp-も変えない) | 実行時依存を足さない（CDN・npm 追加なし、mermaid 本体のソースも持ち込まない）、CSP も変えない | accepted | mermaid.md |
| Mermaid レンダラ | [ADR-005](mermaid.md#adr-005-戻り値契約を--svg----line---null-の3値にし、失敗の種類を呼び出し側の分岐に写す) | 戻り値契約を `{ svg }` / `{ line }` / `null` の3値にし、失敗の種類を呼び出し側の分岐に写す | accepted | mermaid.md |
| リリース | [ADR-001](release.md#adr-001-版は-141（patch）にする) | 版は `1.4.1`（patch）にする | accepted | release.md |
| リリース | [ADR-002](release.md#adr-002-コミットは機能＋release-141-の2本、タグは-release-コミットに付ける) | コミットは機能＋`Release 1.4.1` の2本、タグは Release コミットに付ける | accepted | release.md |
| リリース | [ADR-003](release.md#adr-003-changelog-の-141-節は--added-と--fixed-に分ける) | CHANGELOG の 1.4.1 節は `### Added` と `### Fixed` に分ける | accepted | release.md |
| リリース | [ADR-004](release.md#adr-004-リリース整合テストは「タグが指すコミット」を見る。head-は見ない) | リリース整合テストは「タグが指すコミット」を見る。HEAD は見ない | accepted | release.md |
| リリース | [ADR-005](release.md#adr-005-タグ未作成は既定で-skip、require_tag1-のときだけ必須にする) | タグ未作成は既定で skip、`REQUIRE_TAG=1` のときだけ必須にする | accepted | release.md |
| リリース | [ADR-006](release.md#adr-006-既存の2コミットは-amend-せず、修正は追加コミットで積む) | 既存の2コミットは amend せず、修正は追加コミットで積む | accepted | release.md |
| リリース | [ADR-007](release.md#adr-007-push-は今回だけの承認で-main-と-v140--v141-に限る) | push は今回だけの承認で `main` と `v1.4.0` / `v1.4.1` に限る | accepted | release.md |
| リリース | [ADR-008](release.md#adr-008-版は-150（minor）にする) | 版は `1.5.0`（minor）にする | accepted | release.md |
| リリース | [ADR-009](release.md#adr-009-停止点はコミットと注釈タグまで。push-はしない) | 停止点はコミットと注釈タグまで。push はしない | accepted | release.md |
| リリース | [ADR-010](release.md#adr-010-前回-retro-の-low-の申し送りは今回に含めない) | 前回 RETRO の low の申し送りは今回に含めない | accepted | release.md |
| リリース | [ADR-011](release.md#adr-011-初出の機能には「この版が初出」を添え、権限追加は--changed-に分ける) | 初出の機能には「この版が初出」を添え、権限追加は `### Changed` に分ける | accepted | release.md |
| リリース | [ADR-012](release.md#adr-012-changelog-の-unreleased-には追記しない) | CHANGELOG の Unreleased には追記しない | accepted | release.md |
| テスト | [ADR-001](testing.md#adr-001-テストは汎用題材のみ。node-層はスタブ-dom-で描画関数を直接呼び、e2e-は-markdown-フェンスからの実経路を通す) | テストは汎用題材のみ。node 層はスタブ DOM で描画関数を直接呼び、e2e は Markdown フェンスからの実経路を通す | accepted | testing.md |
| テスト | [ADR-002](testing.md#adr-002-dom-テストは1ページ1シナリオ（case）に分離し、フィクスチャから-blob-読みを外す) | DOM テストは1ページ1シナリオ（`?case=`）に分離し、フィクスチャから Blob 読みを外す | accepted | testing.md |
