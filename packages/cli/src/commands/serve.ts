// oxlint-disable-next-line import/no-nodejs-modules -- CLI serve command
import process from "node:process";
import { resolveCanonicalRepositoryRoot } from "@ramune/hooks/core";
import {
  GraphStore,
  loadRamuneConfig,
  startRamuneHttpServer,
  type RunningRamuneHttpServer,
} from "@ramune/mcp-server";
import { parsePortAndCwdArgs } from "../args.ts";

async function shutdown(running: RunningRamuneHttpServer): Promise<void> {
  try {
    await running.close();
  } finally {
    process.exit(0);
  }
}

export async function runServeCommand(args: readonly string[]): Promise<void> {
  const { port, cwd } = parsePortAndCwdArgs(args);
  const repositoryRoot = resolveCanonicalRepositoryRoot(cwd ?? process.cwd());
  const config = await loadRamuneConfig(repositoryRoot);
  const store = new GraphStore({
    repositoryRoot,
    verificationCommand: config.verificationCommand,
  });
  const running = await startRamuneHttpServer({ store, repositoryRoot, port });
  process.stdout.write(
    `ramune MCP server listening on http://127.0.0.1:${String(running.port)}/mcp\n`,
  );

  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.on(signal, () => {
      void shutdown(running);
    });
  }
}
