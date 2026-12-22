import { runPreToolUseCli } from "../../core/pre-tool-use-execution.ts";
import { formatMuseDeny } from "./formatter.ts";
import { runMuseHook } from "./runner.ts";

export async function main(): Promise<void> {
  await runPreToolUseCli({
    clientLabel: "muse",
    runHook: runMuseHook,
    formatDeny: formatMuseDeny,
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await main();
}
