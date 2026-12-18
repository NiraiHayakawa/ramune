# ramune

Coding Agent の作業を依存関係付きのタスクグラフ（`.ramune/graph.json`）として管理し、並列 Worker の隔離 worktree 実行と直列の統合工程（検証・publish）を機械強制する実行基盤です。

## 構成

- `packages/graph`: DAG モデル、branded 型、zod スキーマ、不変条件、差分操作
- `packages/git`: worktree 割当・回収、merge、検証実行、canonical publish
- `packages/hooks`: Claude Code / Antigravity / Codex CLI 向け PreToolUse hook
- `packages/mcp-server`: Streamable HTTP 共有 MCP サーバと `ramune.config.json` 読込
- `packages/viewer`: 読み取り専用タスクグラフビューア

## 検証

```sh
mise run install
mise run check
```
