/**
 * Codex CLI のツール名（ramune_*, apply_diff, write_file）を抽象 ActionType にマッピングする。
 */
import type { ActionType } from "../../core/actions.ts";
import { EXTENDED_MCP_ENTRIES } from "../../core/mcp-tool-actions.ts";
import { UnknownActionError } from "../../core/policy.ts";

const CODEX_TOOL_TO_ACTION: ReadonlyMap<string, ActionType> = new Map<string, ActionType>([
  ...EXTENDED_MCP_ENTRIES,
  ["apply_diff", "FILE_MUTATION"],
  ["write_file", "FILE_MUTATION"],
]);

export function mapCodexToolToAction(toolName: string): ActionType {
  const action = CODEX_TOOL_TO_ACTION.get(toolName);
  if (action === undefined) {
    throw new UnknownActionError(toolName);
  }
  return action;
}
