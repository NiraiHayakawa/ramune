# 0015. 単一自己完結型 CLI パッケージ（`@niraihayakawa/ramune`）で配布する

- 状態: 承認済み（サブコマンド構成と init 引数は [ADR 0016](0016-stdio-mcp-proxy-and-muse-harness.md) で一部上書き）
- 決定日: 2026-12-18

## 文脈

`ramune` を複数リポジトリへ導入する際、毎回導入先リポジトリの pnpm workspace へソースを複製したり、`mise run` で `node .../main.ts` を直接叩いたりすると、更新・依存管理・hook 起動が各リポジトリに分散する。一方で PreToolUse hook（`ramune hook <client>`）はツール呼び出しごとに毎回起動されるため、`node_modules` 非依存・高速起動の境界（[ADR 0004](0004-harness-bootstrap.md)）を崩してはならない。

## 決定

1. `packages/cli`（`@niraihayakawa/ramune`, bin `ramune`）を追加し、`serve` / `status` / `viewer` / `hook <claude|antigravity|codex>` / `init` の 5 サブコマンドを提供する。
2. ビルド成果物 `packages/cli/dist/` を用途別に 3 本のバンドル＋静的アセットへ分割する:
   - `dist/cli.mjs`: `node:process` のみに依存する薄いルータ。
   - `dist/hook.mjs`: `@ramune/hooks` のみを同梱した外部依存ゼロバンドル（`hook` 起動時に MCP / Zod / Ajv を一切ロードしない）。
   - `dist/app.mjs`: `@ramune/mcp-server` / `@ramune/graph` を同梱したバンドル。
   - `dist/viewer/`: `@ramune/viewer` の事前ビルド済み静的ファイル。
3. `tests/policy/harness-bootstrap` で `dist/cli.mjs` と `dist/hook.mjs` が外部パッケージへの bare import を持たないことを機械検証する。

## 理由と捨てた代替案

- **代替案 A: 導入先リポジトリごとに 5 パッケージの workspace を維持する。** 採らない。外部リポジトリへの導入コストが高く、`webapp-blueprint` からの切り出し目的と反する。
- **代替案 B: すべてを単一バンドル 1 ファイルへ混ぜる。** 採らない。PreToolUse hook が毎回 MCP サーバや Ajv・Zod をロードすることになり、起動遅延と依存汚染の原因になる。

## 影響

- 導入先リポジトリは `ramune init --verify "<cmd>" --port <port>` で `ramune.config.json`、`.mcp.json`、各クライアントの hook 設定、エージェント定義を一括生成できる。
- `ramune viewer` は `dist/viewer/` を直接配信し、導入先リポジトリ側へ `vite` 依存を要求しない。
