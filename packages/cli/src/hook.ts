// Zero-dependency hook router bundled separately so PreToolUse invocations never load MCP/Zod/Ajv.
import { main as runAntigravityCli } from "@ramune/hooks/antigravity";
import { main as runClaudeCli } from "@ramune/hooks/claude";
import { main as runCodexCli } from "@ramune/hooks/codex";
import { main as runMuseCli } from "@ramune/hooks/muse";

const HOOK_RUNNERS: ReadonlyMap<string, () => Promise<void>> = new Map([
  ["claude", runClaudeCli],
  ["antigravity", runAntigravityCli],
  ["codex", runCodexCli],
  ["muse", runMuseCli],
]);

export async function runHookCommand(args: readonly string[]): Promise<void> {
  const [client, ...extra] = args;
  if (extra.length > 0) {
    throw new Error(`Unexpected arguments for "ramune hook": ${extra.join(" ")}`);
  }
  const runner = client === undefined ? undefined : HOOK_RUNNERS.get(client);
  if (runner === undefined) {
    throw new Error(
      `Unknown hook client "${client ?? ""}". Expected one of: claude, antigravity, codex, muse.`,
    );
  }
  await runner();
}
