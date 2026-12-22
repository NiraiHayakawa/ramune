/**
 * Codex CLI PreToolUse hook CLI エントリポイント。
 */
import { runPreToolUseCli } from "../../core/pre-tool-use-execution.ts";
import { formatCodexDeny } from "./formatter.ts";
import { runCodexHook } from "./runner.ts";

export async function main(): Promise<void> {
  await runPreToolUseCli({
    clientLabel: "codex",
    runHook: runCodexHook,
    formatDeny: formatCodexDeny,
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await main();
}
