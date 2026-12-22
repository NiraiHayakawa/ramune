import { executePreToolUseHook } from "../../core/pre-tool-use-execution.ts";
import { formatMuseAllow, formatMuseDecision, formatMuseDeny } from "./formatter.ts";
import { resolveMuseRole } from "./role-resolver.ts";
import { parseMuseInput } from "./schema.ts";
import { mapMuseToolToAction } from "./tool-mapping.ts";

const MUSE_PIPELINE = {
  clientLabel: "muse",
  parseInput: parseMuseInput,
  resolveRole: resolveMuseRole,
  extractToolName: (input: ReturnType<typeof parseMuseInput>) => input.toolName,
  mapToolToAction: mapMuseToolToAction,
  formatAllow: formatMuseAllow,
  formatDeny: formatMuseDeny,
  formatDecision: formatMuseDecision,
};

export function runMuseHook(rawInput: string, cwd?: string): string {
  return executePreToolUseHook(MUSE_PIPELINE, rawInput, cwd);
}
