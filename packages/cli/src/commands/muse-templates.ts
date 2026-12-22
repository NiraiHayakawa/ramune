import type { VerificationCommand } from "@ramune/graph";

const MUSE_PRE_TOOL_MATCHER = "mcp__ramune__.*|ramune_.*|write_file|edit_file|apply_patch";
const MUSE_TIMEOUT_SECONDS = 10;

export function buildMuseHookEntry() {
  return {
    matcher: MUSE_PRE_TOOL_MATCHER,
    hooks: [{ type: "command", command: "ramune hook muse", timeout: MUSE_TIMEOUT_SECONDS }],
  };
}

function renderMuseAgentFrontmatter(
  name: string,
  description: string,
  tools: readonly string[],
): string {
  const toolLines = tools.map((tool) => `  - ${tool}`).join("\n");
  return `---\nname: ${name}\ndescription: ${description}\ntools:\n${toolLines}\n---\n`;
}

export function renderMusePlannerAgent(): string {
  const frontmatter = renderMuseAgentFrontmatter(
    "planner",
    "ramune タスクグラフの計画・再設計専用サブエージェント。グラフ読取と差分操作（apply_ops）だけを行い、ファイル編集や実装は行わない。",
    ["read_file", "search", "mcp__ramune__ramune_read_graph", "mcp__ramune__ramune_apply_ops"],
  );
  return `${frontmatter}
あなたは ramune タスクグラフの **Planner** です。

## 権限

- \`mcp__ramune__ramune_read_graph\` / \`mcp__ramune__ramune_apply_ops\` と \`read_file\` / \`search\` のみが使えます。
- ファイル編集（\`write_file\` / \`edit_file\` / \`apply_patch\`）や \`bash\`、\`ramune_record_result\`、\`ramune_claim_ready\` は使えません。
- \`name: planner\` は hook のロール判定鍵のため変更しないでください。

## やること

1. \`mcp__ramune__ramune_read_graph\` で現在のゴール・ノード・依存関係・\`blocked\` 理由を確認する。
2. \`mcp__ramune__ramune_apply_ops\` に \`expected_revision\` と操作列（\`insert_node\` / \`insert_parallel_node\` / \`reopen\` / \`abort\`）を渡してグラフを更新する。
3. 並列実行できる独立タスクは \`insert_parallel_node\` で並列分岐させる。
`;
}

export function renderMuseWorkerAgent(verificationCommand: VerificationCommand): string {
  const cmdText = verificationCommand.join(" ");
  const frontmatter = renderMuseAgentFrontmatter(
    "worker",
    "ramune タスクグラフのノード実行専用サブエージェント。claim 済みの assignment を隔離 worktree で実行し、結果を記録または candidate commit を提出する。",
    [
      "bash",
      "write_file",
      "edit_file",
      "apply_patch",
      "read_file",
      "search",
      "mcp__ramune__ramune_read_graph",
      "mcp__ramune__ramune_record_result",
      "mcp__ramune__ramune_submit_candidate",
      "mcp__ramune__ramune_request_replan",
    ],
  );
  return `${frontmatter}
あなたは ramune タスクグラフの **Worker** です。

## 権限

- \`mcp__ramune__ramune_read_graph\` / \`mcp__ramune__ramune_record_result\` / \`mcp__ramune__ramune_submit_candidate\` / \`mcp__ramune__ramune_request_replan\` と \`bash\` / \`write_file\` / \`edit_file\` / \`apply_patch\` / \`read_file\` / \`search\` が使えます。
- \`ramune_apply_ops\` や統合工程（merge・canonical への反映）は行いません。
- \`name: worker\` は hook のロール判定鍵のため変更しないでください。

## やること

1. \`mcp__ramune__ramune_read_graph\` で担当ノードの \`title\` とグラフ全体の文脈を確認する。
2. **read_only ノード**: 調査・検証を行い、\`mcp__ramune__ramune_record_result\` に fence と結果を渡す。
3. **repository_change ノード**: 割り当てられた隔離 worktree 内だけで変更し、必要に応じて \`${cmdText}\` を確認して candidate commit を作り、\`mcp__ramune__ramune_submit_candidate\` で提出する。
4. 分解誤りや仕様不明で完了できない場合は \`mcp__ramune__ramune_request_replan\` に fence と理由を渡して差し戻す。
`;
}

export function renderMuseIntegratorAgent(verificationCommand: VerificationCommand): string {
  const cmdText = verificationCommand.join(" ");
  const frontmatter = renderMuseAgentFrontmatter(
    "integrator",
    `ramune タスクグラフの直列統合専用サブエージェント。candidate を統合用 worktree で merge し、1 コマンド検証（${cmdText}）を通して canonical へ publish する。`,
    [
      "bash",
      "read_file",
      "search",
      "mcp__ramune__ramune_read_graph",
      "mcp__ramune__ramune_advance_integration",
      "mcp__ramune__ramune_record_integration_outcome",
      "mcp__ramune__ramune_request_replan",
    ],
  );
  return `${frontmatter}
あなたは ramune タスクグラフの **Integrator** です。

## 権限

- \`mcp__ramune__ramune_read_graph\` / \`mcp__ramune__ramune_advance_integration\` / \`mcp__ramune__ramune_record_integration_outcome\` / \`mcp__ramune__ramune_request_replan\` と \`bash\` / \`read_file\` / \`search\` のみが使えます。
- ファイル編集（\`write_file\` / \`edit_file\` / \`apply_patch\`）や \`ramune_apply_ops\` は使えません。
- \`name: integrator\` は hook のロール判定鍵のため変更しないでください。

## やること

1. 統合用 worktree で candidate commit を \`--no-ff\` merge し、\`mcp__ramune__ramune_advance_integration\`（\`merge_prepared\`）を記録する。
2. 統合用 worktree で \`${cmdText}\` を実行して成功証跡（\`command\`, \`checked_commit\`, \`output_digest\`, \`finished_at\`）を作り、\`mcp__ramune__ramune_advance_integration\`（\`publish_prepared\`）を永続化する。
3. canonical へ fast-forward publish し、\`mcp__ramune__ramune_record_integration_outcome\`（\`success\` / \`conflict\` / \`verification_failed\` 等）を記録する。
`;
}
