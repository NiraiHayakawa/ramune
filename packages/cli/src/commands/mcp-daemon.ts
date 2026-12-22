// oxlint-disable-next-line import/no-nodejs-modules -- spawning detached repo HTTP daemon
import { spawn } from "node:child_process";
// oxlint-disable-next-line import/no-nodejs-modules -- reading current process execPath
import process from "node:process";
// oxlint-disable-next-line import/no-nodejs-modules -- polling wait for detached daemon readiness
import { setTimeout as delay } from "node:timers/promises";
// oxlint-disable-next-line import/no-nodejs-modules -- resolving sibling cli.mjs bundle path
import { fileURLToPath } from "node:url";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import {
  readLiveGraphOwner,
  type CallToolArguments,
  type CallToolResult,
  type OwnerMarker,
} from "@ramune/mcp-server";
import { z } from "zod";

const DAEMON_POLL_INTERVAL_MS = 25;
const DAEMON_START_TIMEOUT_MS = 5000;

const callToolResultSchema = z.looseObject({
  isError: z.boolean().optional(),
  content: z.array(
    z.looseObject({
      type: z.literal("text"),
      text: z.string(),
    }),
  ),
});

function resolveCliEntryPath(): string {
  return fileURLToPath(new URL("cli.mjs", import.meta.url));
}

function spawnDetachedServeDaemon(repositoryRoot: string): void {
  const child = spawn(
    process.execPath,
    [resolveCliEntryPath(), "serve", "--ephemeral-port", "--cwd", repositoryRoot],
    {
      cwd: repositoryRoot,
      detached: true,
      stdio: "ignore",
    },
  );
  child.unref();
}

async function waitForLiveOwner(repositoryRoot: string): Promise<OwnerMarker> {
  const deadline = Date.now() + DAEMON_START_TIMEOUT_MS;
  while (Date.now() < deadline) {
    // oxlint-disable-next-line no-await-in-loop -- sequential polling for daemon ownership marker
    const live = await readLiveGraphOwner(repositoryRoot);
    if (live !== undefined) {
      return live;
    }
    // oxlint-disable-next-line no-await-in-loop -- sequential polling interval
    await delay(DAEMON_POLL_INTERVAL_MS);
  }
  throw new Error(
    `Timed out after ${String(DAEMON_START_TIMEOUT_MS)}ms waiting for ramune HTTP server in ${repositoryRoot}.`,
  );
}

export async function ensureRepoHttpDaemon(repositoryRoot: string): Promise<OwnerMarker> {
  const existing = await readLiveGraphOwner(repositoryRoot);
  if (existing !== undefined) {
    return existing;
  }
  spawnDetachedServeDaemon(repositoryRoot);
  return await waitForLiveOwner(repositoryRoot);
}

export async function callRepoHttpDaemon(
  owner: OwnerMarker,
  toolName: string,
  rawArguments: CallToolArguments,
): Promise<CallToolResult> {
  const client = new Client({ name: "ramune-stdio-proxy", version: "0.0.0" });
  const transport = new StreamableHTTPClientTransport(
    new URL(`http://127.0.0.1:${String(owner.port)}/mcp`),
  );
  await client.connect(transport);
  try {
    const rawResult = await client.callTool({ name: toolName, arguments: rawArguments });
    const parsed = callToolResultSchema.parse(rawResult);
    return parsed.isError === undefined
      ? { content: parsed.content }
      : { isError: parsed.isError, content: parsed.content };
  } finally {
    await client.close();
  }
}
