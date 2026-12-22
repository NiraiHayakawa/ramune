import { runInitCommand } from "./commands/init.ts";
import { runMcpCommand } from "./commands/mcp.ts";
import { runServeCommand } from "./commands/serve.ts";
import { runStatusCommand } from "./commands/status.ts";
import { runViewerCommand } from "./commands/viewer.ts";

const APP_COMMANDS: ReadonlyMap<string, (args: readonly string[]) => Promise<void>> = new Map([
  ["mcp", runMcpCommand],
  ["serve", runServeCommand],
  ["status", runStatusCommand],
  ["viewer", runViewerCommand],
  ["init", runInitCommand],
]);

export async function runAppCommand(subcommand: string, args: readonly string[]): Promise<void> {
  const handler = APP_COMMANDS.get(subcommand);
  if (handler === undefined) {
    throw new Error(`Unknown command "${subcommand}".`);
  }
  await handler(args);
}
