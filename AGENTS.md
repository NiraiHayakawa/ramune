# AGENTS.md

ramune の開発規範。設計の正本は [docs/design/parallel-execution.md](docs/design/parallel-execution.md)、決定ログは [docs/adr/README.md](docs/adr/README.md)。

## 絶対規約

1. [契約が単一の真実源である](docs/principles/contract-is-ssot.md) — 実装層は再生成可能に保ち、生成物はコミットしない
2. [fail fast](docs/principles/fail-fast.md) — silent fallback・デフォルト値フォールバック・自動リトライによる隠蔽を作らない
3. [後方互換レイヤを作らない](docs/principles/no-compatibility-layer.md) — 破壊的変更は歴史的経緯の痕跡ごと消す
4. [規約は機械で縛る](docs/principles/enforce-with-machines.md) — 散文は最後の手段。抑制（lint 無効化・除外・baseline）には理由を書く
5. [決定ログと現行規範の二層](docs/principles/docs-two-layer.md) — ADR と AGENTS.md 階層を混在させない
6. [テスト対象は公開契約のみ](docs/principles/test-public-contract-only.md) — 実装詳細に依存したテストを書かない
7. [拡張はファイルの追加で表現される](docs/principles/extension-adds-files.md) — 吹き溜まり名・prefix 疑似名前空間を禁止する
8. [検証は 1 コマンド](docs/principles/one-command-verification.md) — 検査ロジックを CI 側に二重管理しない
9. [秘密は参照だけを置く](docs/principles/secrets-by-reference.md) — 実値は repo に置かない
10. [依存は完全固定する](docs/principles/pin-dependencies.md) — 新規公開バージョンには採用までの待機期間を置く
11. [知見は正本へ還流する](docs/principles/knowledge-flows-back.md) — 昇格していない記憶は正本ではない
12. [観測できる形で作る](docs/principles/observable-by-design.md) — message はフィールドからの描画であり乖離しない

## パッケージ構成

- `packages/graph/` — DAG モデル（v2）・branded 型・zod スキーマ・不変条件検査・差分操作
- `packages/git/` — 隔離 worktree の割当と回収・統合 merge・検証コマンド実行・canonical publish CAS
- `packages/hooks/` — Claude Code / Antigravity / Codex CLI / Muse Code 向け PreToolUse hook（`node_modules` 非依存）
- `packages/mcp-server/` — Streamable HTTP 共有 MCP サーバ・stdio プロキシ・グラフ永続化（[ADR 0014](docs/adr/0014-configurable-verification-command.md) / [ADR 0016](docs/adr/0016-stdio-mcp-proxy-and-muse-harness.md)）
- `packages/viewer/` — タスクグラフの読み取り専用ビューア
- `packages/cli/` — 単一自己完結型 CLI（`ramune` コマンド。[packages/cli/package.json](packages/cli/package.json) / [ADR 0015](docs/adr/0015-unified-cli-distribution.md) / [ADR 0016](docs/adr/0016-stdio-mcp-proxy-and-muse-harness.md)）

## コマンド

正本は [mise.toml](mise.toml)。

| コマンド              | 内容                                      |
| --------------------- | ----------------------------------------- |
| `mise run install`    | lockfile どおりに依存をインストールする   |
| `mise run check`      | 全ゲートを実行する                        |
| `mise run viewer:dev` | `packages/viewer/` の開発サーバを起動する |
