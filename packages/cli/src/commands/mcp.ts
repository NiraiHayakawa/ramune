// oxlint-disable-next-line import/no-nodejs-modules -- CLI mcp command
import process from "node:process";
import { GraphLocatorError, resolveCanonicalRepositoryRoot } from "@ramune/hooks/core";
import {
  RamuneConfigCorruptedError,
  RamuneConfigNotFoundError,
  loadRamuneConfig,
  startRamuneStdioProxy,
  type CallToolArguments,
  type CallToolResult,
  type RunningRamuneStdioProxy,
} from "@ramune/mcp-server";
import { parseCwdOnlyArgs } from "../args.ts";
import { callRepoHttpDaemon, ensureRepoHttpDaemon } from "./mcp-daemon.ts";

function toErrorResult(error: Error): CallToolResult {
  return {
    isError: true,
    content: [{ type: "text", text: error.message }],
  };
}

function isPreconditionConfigError(error: Error): boolean {
  return (
    error instanceof GraphLocatorError ||
    error instanceof RamuneConfigNotFoundError ||
    error instanceof RamuneConfigCorruptedError
  );
}

async function forwardToolCall(
  workingDirectory: string,
  toolName: string,
  rawArguments: CallToolArguments,
): Promise<CallToolResult> {
  try {
    const repositoryRoot = resolveCanonicalRepositoryRoot(workingDirectory);
    await loadRamuneConfig(repositoryRoot);
    const owner = await ensureRepoHttpDaemon(repositoryRoot);
    return await callRepoHttpDaemon(owner, toolName, rawArguments);
  } catch (error) {
    if (error instanceof Error && isPreconditionConfigError(error)) {
      return toErrorResult(error);
    }
    throw error;
  }
}

async function shutdown(proxy: RunningRamuneStdioProxy): Promise<void> {
  try {
    await proxy.close();
  } finally {
    process.exit(0);
  }
}

export async function runMcpCommand(args: readonly string[]): Promise<void> {
  const { cwd } = parseCwdOnlyArgs(args);
  const workingDirectory = cwd ?? process.cwd();
  const proxy = await startRamuneStdioProxy(
    async (toolName, rawArguments) =>
      await forwardToolCall(workingDirectory, toolName, rawArguments),
  );

  let closing = false;
  const triggerShutdown = () => {
    if (closing) {
      return;
    }
    closing = true;
    void shutdown(proxy);
  };

  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.on(signal, triggerShutdown);
  }
  process.stdin.once("end", triggerShutdown);
  process.stdin.once("close", triggerShutdown);
}
