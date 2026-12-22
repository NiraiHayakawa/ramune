# ADR 索引

ramune の技術決定ログ。現行規範は [AGENTS.md](../../AGENTS.md)、設計の正本は [parallel-execution.md](../design/parallel-execution.md) に置く。

| #    | タイトル                                                                                                                               | 状態                          | 決定日     |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- | ---------- |
| 0001 | [ramune のアーキテクチャ](0001-ramune-architecture.md)                                                                                 | 承認済み                      | 2026-08-08 |
| 0002 | [Worker から Planner への差し戻し経路（block / ramune_request_replan）](0002-worker-replan-signal.md)                                  | 承認済み                      | 2026-08-08 |
| 0003 | [ramune モードの状態機構: 環境変数からグラフの session フィールドへ](0003-ramune-mode-session-field.md)                                | 承認済み                      | 2026-08-09 |
| 0004 | [ハーネスの起動経路が依存インストールを自分で保証する](0004-harness-bootstrap.md)                                                      | 承認済み                      | 2026-08-10 |
| 0005 | [ramune が縛るのは変更であって観測ではない](0005-ramune-restricts-mutation-not-observation.md)                                         | 承認済み                      | 2026-08-12 |
| 0006 | [`Bash` は ramune の強制対象から外す](0006-bash-outside-ramune-enforcement.md)                                                         | 承認済み                      | 2026-08-12 |
| 0007 | [差し戻しの解決は、グラフに書き込んでから再開する](0007-blocked-resolution-must-land-in-the-graph.md)                                  | 承認済み                      | 2026-08-12 |
| 0008 | [anti-slop の 15 ルールを vendor して全面採用する](0008-vendor-anti-slop-oxlint-rules.md)                                              | 承認済み                      | 2026-08-18 |
| 0009 | [Worker の並列実行は、グラフに外在化した fenced assignment で排他する](0009-parallel-execution-fenced-assignment.md)                   | 承認済み                      | 2026-08-24 |
| 0010 | [書き込みノードは隔離 worktree で candidate を作り、直列の統合工程を経て done になる](0010-isolated-worktree-serial-integration.md)    | 承認済み                      | 2026-08-24 |
| 0011 | [integration conflict は機械が conflict 解消ノードを挿入する](0011-machine-inserted-conflict-node.md)                                  | 承認済み                      | 2026-08-24 |
| 0012 | [ramune の MCP サーバは spec 2026-07-28 の単一共有 HTTP サーバにする](0012-mcp-v2-shared-http-server.md)                               | 承認済み（一部上書き → 0016） | 2026-08-24 |
| 0013 | [Planner の構造操作に並列分岐（insert_parallel_node）を追加する](0013-insert-parallel-node.md)                                         | 承認済み                      | 2026-08-25 |
| 0014 | [統合検証コマンドを `ramune.config.json` と `GraphV2.verificationCommand` で設定可能にする](0014-configurable-verification-command.md) | 承認済み                      | 2026-12-18 |
| 0015 | [単一自己完結型 CLI パッケージ（`@niraihayakawa/ramune`）で配布する](0015-unified-cli-distribution.md)                                 | 承認済み（一部上書き → 0016） | 2026-12-18 |
| 0016 | [stdio プロキシ（ramune mcp）による共有 HTTP writer 自動起動と Muse Code ハーネス対応](0016-stdio-mcp-proxy-and-muse-harness.md)       | 承認済み                      | 2026-12-22 |
