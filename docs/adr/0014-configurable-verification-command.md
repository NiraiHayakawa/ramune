# 0014. 統合検証コマンドを `ramune.config.json` と `GraphV2.verificationCommand` で設定可能にする

- 状態: 承認済み
- 決定日: 2026-12-18

## 文脈

ramune が `webapp-blueprint` の `tools/ramune/` に同梱されていた時点では、統合工程の 1 コマンド検証の証跡型（`SuccessfulCheck` / `FailedCheck`）と `packages/git` の既定値に `"mise run check"` がリテラル固定されていた。独立ツールとして任意のリポジトリで使うには、`pnpm test` や `cargo test`、`just check` などリポジトリごとの 1 コマンド検証をそのまま扱える必要がある。

## 決定

1. `GraphV2` に必須フィールド `verificationCommand: readonly [NonEmptyString, ...NonEmptyString[]]` を持たせ、`SuccessfulCheck.command` / `FailedCheck.command` の型をその `VerificationCommand` タプルに揃える。
2. 導入先リポジトリの canonical ルートに置く `ramune.config.json`（`{ "verificationCommand": ["..."] }`）を唯一の外部設定とし、`GraphStore` と `ramune serve` 起動時に読み込む。設定ファイル欠落・形式不正・既存 `.ramune/graph.json` との不一致はいずれもデフォルト値へフォールバックせず即座にエラーとする（[fail-fast](../principles/fail-fast.md)）。
3. `advanceIntegration` / `recordIntegrationOutcome`（`verification_failed`）/ 不変条件検査 / `@ramune/git` の `toVerificationEvidence` は、提示された証跡の `command` が `graph.verificationCommand`（または期待コマンド）と要素単位で完全一致することを機械検証する。

## 理由と捨てた代替案

- **代替案 A: 未設定時の既定値として `["mise", "run", "check"]` を残す。** 採らない。`mise` を使わないリポジトリで設定忘れが `ENOENT` や誤ったコマンド実行に化けるサイレントフォールバックになるため。
- **代替案 B: 既存の `"mise run check"` 文字列形式と並列互換にする。** 採らない。[後方互換レイヤを作らない](../principles/no-compatibility-layer.md) に従い、v2 スキーマの証跡契約を一本化する。

## 影響

- `packages/graph` / `packages/git` / `packages/mcp-server` / `packages/viewer` の `GraphV2`・証跡型・フィクスチャが `VerificationCommand` タプルを使用する。
- 導入先リポジトリには `ramune.config.json` の配置が必須になる。
