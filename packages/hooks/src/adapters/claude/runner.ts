/**
 * Claude Code PreToolUse hook の実行パイプライン。
 */
import { executePreToolUseHook } from "../../core/pre-tool-use-execution.ts";
import { formatClaudeAllow, formatClaudeDecision, formatClaudeDeny } from "./formatter.ts";
import { resolveClaudeRole } from "./role-resolver.ts";
import { parseClaudeInput } from "./schema.ts";
import { mapClaudeToolToAction } from "./tool-mapping.ts";

const CLAUDE_PIPELINE = {
  clientLabel: "claude",
  parseInput: parseClaudeInput,
  resolveRole: resolveClaudeRole,
  extractToolName: (input: ReturnType<typeof parseClaudeInput>) => input.toolName,
  mapToolToAction: mapClaudeToolToAction,
  formatAllow: formatClaudeAllow,
  formatDeny: formatClaudeDeny,
  formatDecision: formatClaudeDecision,
};

export function runClaudeHook(rawInput: string, cwd?: string): string {
  return executePreToolUseHook(CLAUDE_PIPELINE, rawInput, cwd);
}
