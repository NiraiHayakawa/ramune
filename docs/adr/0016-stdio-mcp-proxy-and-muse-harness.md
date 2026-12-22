# 0016. stdio プロキシ（ramune mcp）による共有 HTTP writer 自動起動と Muse Code ハーネス対応

- 状態: 承認済み
- 決定日: 2026-12-22

## 文脈

`required: true` の MCP クライアント（Muse Code 等）は `SessionStart` hook より先に MCP 接続と `.mcp.json` 検証を行う。固定ポートの手動 `ramune serve` や hook 経由の起動では、接続失敗や複数リポジトリ間のポート衝突が避けられない。一方で [ADR 0010](0010-isolated-worktree-serial-integration.md) と [ADR 0012](0012-mcp-v2-shared-http-server.md) が定めた canonical リポジトリあたり単一 HTTP writer の不変条件は維持する必要がある。

## 決定

1. `ramune mcp`（`stdio` プロキシ）を追加する。起動時はディレクトリ状態を問わず 13 ツールを公開し、ツール呼び出し時に canonical ルート解決と `ramune.config.json` 読込を行う。未初期化または非 Git 環境では既定値フォールバックなしで即座にエラー応答する。初期化済みリポジトリでは `.ramune/server-owner.json`（`pid`, `port`, `repositoryRoot`, `startedAt`、`wx` 排他作成）で生存 writer を確認し、不在時のみ `ramune serve --ephemeral-port --cwd <root>` を detached 起動して全 worktree とセッションで共有する。
2. `ramune serve` は `--port <1-65535>` と `--ephemeral-port`（`port: 0`）の排他必須とする。`ramune init` から `--port` を廃止し、`.mcp.json` に `{"type": "stdio", "command": "ramune", "args": ["mcp"]}` を出力する。
3. Muse Code 向け PreToolUse hook アダプタ（`@ramune/hooks/muse`, `ramune hook muse`）と、`ramune init` による `.muse/hooks.json` および `.agents/agents/{planner,worker,integrator}.md` の生成を追加する。共通の PreToolUse 実行骨格は `packages/hooks/src/core/` へ抽出する。

## 理由と捨てた代替案

- **代替案 A: `SessionStart` hook で固定ポートの `ramune serve` を起動する。** 採らない。`required: true` の MCP 初期化に間に合わず、複数リポジトリ同時利用時にポートが衝突する。
- **代替案 B: `stdio` プロセスごとに `GraphStore` を直接開く。** 採らない。複数 worktree や複数セッションで多重 writer になり、[ADR 0010](0010-isolated-worktree-serial-integration.md) と [ADR 0012](0012-mcp-v2-shared-http-server.md) の単一 writer 前提を壊す。
- **代替案 C: 未初期化ディレクトリで `ramune mcp` プロセス自体を異常終了させる。** 採らない。ユーザー設定で `required: true` を常時有効にしたクライアントが通常ディレクトリで起動不能になる。

## 影響

- [ADR 0012](0012-mcp-v2-shared-http-server.md) の「単一共有 Streamable HTTP writer」は維持しつつ、`.mcp.json` の接続形態・手動起動前提・固定ポート排他を上書きする。
- [ADR 0015](0015-unified-cli-distribution.md) のサブコマンド構成と `ramune init --port` を上書きする。
- `ramune mcp` からのツール転送は失敗時に自動リトライせず、そのまま呼び出し側へ失敗を返す（[fail-fast](../principles/fail-fast.md)）。
