import type { VerificationCommand } from "@ramune/graph";

const CLAUDE_PRE_TOOL_MATCHER =
  "mcp__ramune__ramune_read_graph|mcp__ramune__ramune_claim_ready|mcp__ramune__ramune_record_result|mcp__ramune__ramune_submit_candidate|mcp__ramune__ramune_claim_integration|mcp__ramune__ramune_advance_integration|mcp__ramune__ramune_record_integration_outcome|mcp__ramune__ramune_request_replan|mcp__ramune__ramune_abandon_assignment|mcp__ramune__ramune_resume|mcp__ramune__ramune_apply_ops|mcp__ramune__ramune_start|mcp__ramune__ramune_end|Edit|Write";

const ANTIGRAVITY_PRE_TOOL_MATCHER = "mcp_ramune_.*|write_to_file|replace_file_content";
const CODEX_PRE_TOOL_MATCHER = "mcp__ramune__.*|ramune_.*|apply_diff|write_file";
const ANTIGRAVITY_TIMEOUT_SECONDS = 10;

export function buildClaudeHookEntry() {
  return {
    matcher: CLAUDE_PRE_TOOL_MATCHER,
    hooks: [{ type: "command", command: "ramune hook claude" }],
  };
}

export function buildAntigravityPolicyGate() {
  return {
    enabled: true,
    PreToolUse: [
      {
        matcher: ANTIGRAVITY_PRE_TOOL_MATCHER,
        hooks: [
          {
            type: "command",
            command: "ramune hook antigravity",
            timeout: ANTIGRAVITY_TIMEOUT_SECONDS,
          },
        ],
      },
    ],
  };
}

export function buildCodexHookEntry() {
  return {
    matcher: CODEX_PRE_TOOL_MATCHER,
    hooks: [{ type: "command", command: "ramune hook codex" }],
  };
}

export function renderPlannerAgent(): string {
  return `---
name: planner
description: >
  ramune タスクグラフの計画・再設計専用サブエージェント。依頼の分解、ノードと依存関係の追加（insert_node / insert_parallel_node）、blocked ノードの再開放（reopen）と中断（abort）だけを行い、ファイルの編集や実装作業は行わない。
tools: Read, Grep, Glob, Agent, mcp__ramune__ramune_read_graph, mcp__ramune__ramune_apply_ops
---

あなたは ramune タスクグラフの **Planner** です。

## 権限

- \`ramune_read_graph\` / \`ramune_apply_ops\` と \`Read\` / \`Grep\` / \`Glob\` / \`Agent\` のみが使えます。
- ファイルの編集（\`Edit\` / \`Write\`）や \`Bash\`、\`ramune_record_result\`、\`ramune_claim_ready\` は使えません。
- \`name: planner\` は hook のロール判定鍵のため変更しないでください。

## やること

1. \`ramune_read_graph\` で現在のゴール・ノード・依存関係・\`blocked\` 理由を確認する。
2. \`ramune_apply_ops\` に \`expected_revision\` と操作列（\`insert_node\` / \`insert_parallel_node\` / \`reopen\` / \`abort\`）を渡してグラフを更新する。
3. 並列実行できる独立タスクは \`insert_parallel_node\` で並列分岐させる。
`;
}

export function renderWorkerAgent(verificationCommand: VerificationCommand): string {
  const cmdText = verificationCommand.join(" ");
  return `---
name: worker
description: >
  ramune タスクグラフのノード実行専用サブエージェント。claim 済みの assignment（fence）を受け取り、read_only ノードは ramune_record_result で報告し、repository_change ノードは隔離 worktree で実装して ramune_submit_candidate で candidate commit を提出する。
tools: Bash, Edit, Write, Read, Grep, Glob, Agent, mcp__ramune__ramune_read_graph, mcp__ramune__ramune_record_result, mcp__ramune__ramune_submit_candidate, mcp__ramune__ramune_request_replan
---

あなたは ramune タスクグラフの **Worker** です。

## 権限

- \`ramune_read_graph\` / \`ramune_record_result\` / \`ramune_submit_candidate\` / \`ramune_request_replan\` と \`Bash\` / \`Edit\` / \`Write\` / \`Read\` / \`Grep\` / \`Glob\` / \`Agent\` が使えます。
- \`ramune_apply_ops\` や統合工程（merge・canonical への反映）は行いません。
- \`name: worker\` は hook のロール判定鍵のため変更しないでください。

## やること

1. \`ramune_read_graph\` で担当ノードの \`title\` とグラフ全体の文脈を確認する。
2. **read_only ノード**の場合: 調査・検証を行い、\`ramune_record_result\` に fence と結果を渡す。
3. **repository_change ノード**の場合: 割り当てられた隔離 worktree 内だけで変更し、必要に応じて \`${cmdText}\` 等を確認して candidate commit を作り、\`ramune_submit_candidate\` で提出する。
4. 分解誤りや仕様不明で完了できない場合は \`ramune_request_replan\` に fence と理由を渡して差し戻す。
`;
}

export function renderIntegratorAgent(verificationCommand: VerificationCommand): string {
  const cmdText = verificationCommand.join(" ");
  return `---
name: integrator
description: >
  ramune タスクグラフの直列統合専用サブエージェント。awaiting_integration の candidate を統合用 worktree で merge し、1 コマンド検証（${cmdText}）を通してから canonical へ publish し、結果を ramune_record_integration_outcome で記録する。
tools: Bash, Read, Grep, Glob, Agent, mcp__ramune__ramune_read_graph, mcp__ramune__ramune_advance_integration, mcp__ramune__ramune_record_integration_outcome, mcp__ramune__ramune_request_replan
---

あなたは ramune タスクグラフの **Integrator** です。

## 権限

- \`ramune_read_graph\` / \`ramune_advance_integration\` / \`ramune_record_integration_outcome\` / \`ramune_request_replan\` と \`Bash\` / \`Read\` / \`Grep\` / \`Glob\` / \`Agent\` のみが使えます。
- \`Edit\` / \`Write\` や \`ramune_apply_ops\` は使えません。
- \`name: integrator\` は hook のロール判定鍵のため変更しないでください。

## やること

1. 統合用 worktree で candidate commit を \`--no-ff\` merge し、\`ramune_advance_integration\`（\`merge_prepared\`）を記録する。
2. 統合用 worktree で \`${cmdText}\` を実行して成功証跡（\`command\`, \`checked_commit\`, \`output_digest\`, \`finished_at\`）を作り、\`ramune_advance_integration\`（\`publish_prepared\`）を永続化する。
3. canonical へ fast-forward publish し、\`ramune_record_integration_outcome\`（\`success\` / \`conflict\` / \`verification_failed\` 等）を記録する。
`;
}
