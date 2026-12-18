import { runInitCommand } from "./commands/init.ts";
import { runServeCommand } from "./commands/serve.ts";
import { runStatusCommand } from "./commands/status.ts";
import { runViewerCommand } from "./commands/viewer.ts";

export async function runAppCommand(subcommand: string, args: readonly string[]): Promise<void> {
  switch (subcommand) {
    case "serve": {
      await runServeCommand(args);
      return;
    }
    case "status": {
      await runStatusCommand(args);
      return;
    }
    case "viewer": {
      await runViewerCommand(args);
      return;
    }
    case "init": {
      await runInitCommand(args);
      return;
    }
    default: {
      throw new Error(`Unknown command "${subcommand}".`);
    }
  }
}
