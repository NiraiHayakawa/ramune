import type { ActionType } from "../../core/actions.ts";
import { EXTENDED_MCP_ENTRIES } from "../../core/mcp-tool-actions.ts";
import { UnknownActionError } from "../../core/policy.ts";

const MUSE_TOOL_TO_ACTION: ReadonlyMap<string, ActionType> = new Map<string, ActionType>([
  ...EXTENDED_MCP_ENTRIES,
  ["write_file", "FILE_MUTATION"],
  ["edit_file", "FILE_MUTATION"],
  ["apply_patch", "FILE_MUTATION"],
]);

export function mapMuseToolToAction(toolName: string): ActionType {
  const action = MUSE_TOOL_TO_ACTION.get(toolName);
  if (action === undefined) {
    throw new UnknownActionError(toolName);
  }
  return action;
}
