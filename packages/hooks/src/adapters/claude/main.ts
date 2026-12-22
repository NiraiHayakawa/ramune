/**
 * Claude Code PreToolUse hook CLI エントリポイント。
 */
import { runPreToolUseCli } from "../../core/pre-tool-use-execution.ts";
import { formatClaudeDeny } from "./formatter.ts";
import { runClaudeHook } from "./runner.ts";

export async function main(): Promise<void> {
  await runPreToolUseCli({
    clientLabel: "claude",
    runHook: runClaudeHook,
    formatDeny: formatClaudeDeny,
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await main();
}
