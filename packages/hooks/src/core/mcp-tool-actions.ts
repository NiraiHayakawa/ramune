import type { ActionType } from "./actions.ts";

const BASE_RAMUNE_TOOL_ACTIONS: readonly (readonly [toolName: string, action: ActionType])[] = [
  ["ramune_read_graph", "READ_GRAPH"],
  ["ramune_claim_ready", "CLAIM_READY"],
  ["ramune_claim_integration", "CLAIM_INTEGRATION"],
  ["ramune_abandon_assignment", "ABANDON_ASSIGNMENT"],
  ["ramune_resume", "RESUME"],
  ["ramune_start", "START_SESSION"],
  ["ramune_end", "END_SESSION"],
  ["ramune_apply_ops", "APPLY_OPS"],
  ["ramune_record_result", "RECORD_RESULT"],
  ["ramune_submit_candidate", "SUBMIT_CANDIDATE"],
  ["ramune_request_replan", "REQUEST_REPLAN"],
  ["ramune_advance_integration", "ADVANCE_INTEGRATION"],
  ["ramune_record_integration_outcome", "RECORD_INTEGRATION_OUTCOME"],
];

export const DOUBLE_UNDERSCORE_MCP_ENTRIES: readonly (readonly [string, ActionType])[] =
  BASE_RAMUNE_TOOL_ACTIONS.map(([name, action]) => [`mcp__ramune__${name}`, action]);

export const EXTENDED_MCP_ENTRIES: readonly (readonly [string, ActionType])[] =
  BASE_RAMUNE_TOOL_ACTIONS.flatMap(([name, action]) => [
    [name, action],
    [`mcp__ramune__${name}`, action],
    [`mcp_ramune_${name}`, action],
  ]);
