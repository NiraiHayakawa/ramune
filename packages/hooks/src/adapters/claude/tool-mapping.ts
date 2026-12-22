/**
 * Claude Code のツール名（mcp__ramune__*, Edit, Write）を抽象 ActionType にマッピングする。
 */
import type { ActionType } from "../../core/actions.ts";
import { DOUBLE_UNDERSCORE_MCP_ENTRIES } from "../../core/mcp-tool-actions.ts";
import { UnknownActionError } from "../../core/policy.ts";

const CLAUDE_TOOL_TO_ACTION: ReadonlyMap<string, ActionType> = new Map<string, ActionType>([
  ...DOUBLE_UNDERSCORE_MCP_ENTRIES,
  ["Edit", "FILE_MUTATION"],
  ["Write", "FILE_MUTATION"],
]);

export function mapClaudeToolToAction(toolName: string): ActionType {
  const action = CLAUDE_TOOL_TO_ACTION.get(toolName);
  if (action === undefined) {
    throw new UnknownActionError(toolName);
  }
  return action;
}
