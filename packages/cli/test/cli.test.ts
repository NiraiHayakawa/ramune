import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { once } from "node:events";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { jsonValueSchema } from "@ramune/graph";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";

const CLI_ENTRY = path.resolve(import.meta.dirname, "../dist/cli.mjs");
const listeningAddressSchema = z.object({ port: z.number() });
const mcpConfigSchema = z.object({ mcpServers: z.record(z.string(), jsonValueSchema) });
const graphVerifySchema = z.object({ verificationCommand: z.array(z.string()) });
const START_TIMEOUT_MS = 10_000;
const EXPECTED_HTTP_OK = 200;

async function findFreePort(): Promise<number> {
  const probe = net.createServer();
  probe.listen(0, "127.0.0.1");
  await once(probe, "listening");
  const { port } = listeningAddressSchema.parse(probe.address());
  probe.close();
  await once(probe, "close");
  return port;
}

function createTempGitRepo(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ramune-cli-e2e-"));
  const init = spawnSync("git", ["init", "-b", "main"], { cwd: dir, encoding: "utf-8" });
  if (init.status !== 0) {
    throw new Error(`git init failed: ${init.stderr}`);
  }
  return dir;
}

function runCli(
  args: readonly string[],
  options: { readonly cwd: string; readonly input?: string },
) {
  return spawnSync("node", [CLI_ENTRY, ...args], {
    cwd: options.cwd,
    input: options.input,
    encoding: "utf-8",
  });
}

async function waitForOutput(child: ChildProcess, pattern: RegExp): Promise<void> {
  // oxlint-disable-next-line promise/avoid-new -- converting child process stream events to a single startup Promise
  await new Promise<void>((resolve, reject) => {
    let output = "";
    const timer = setTimeout(() => {
      reject(new Error(`Timed out waiting for ${String(pattern)}: ${output}`));
    }, START_TIMEOUT_MS);
    const onData = (chunk: Buffer) => {
      output += chunk.toString("utf-8");
      if (pattern.test(output)) {
        clearTimeout(timer);
        resolve();
      }
    };
    child.stdout?.on("data", onData);
    child.stderr?.on("data", onData);
    child.once("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`Process exited early (${String(code)}): ${output}`));
    });
  });
}

async function verifyViewerResponses(viewerPort: number): Promise<void> {
  const htmlRes = await fetch(`http://127.0.0.1:${String(viewerPort)}/`);
  expect(htmlRes.status).toBe(EXPECTED_HTTP_OK);
  const graphRes = await fetch(`http://127.0.0.1:${String(viewerPort)}/graph.json`);
  expect(graphRes.status).toBe(EXPECTED_HTTP_OK);
  const parsedGraph = graphVerifySchema.parse(await graphRes.json());
  expect(parsedGraph.verificationCommand).toStrictEqual(["pnpm", "test"]);
}

function assertActiveHookDenied(repoDir: string): void {
  const denied = runCli(["hook", "claude"], {
    cwd: repoDir,
    input: JSON.stringify({
      tool_name: "mcp__ramune__ramune_apply_ops",
      tool_input: {},
      agent_id: "w-1",
      agent_type: "worker",
      cwd: repoDir,
    }),
  });
  expect(denied.status).toBe(0);
  expect(denied.stdout).toContain('"permissionDecision":"deny"');

  const museDenied = runCli(["hook", "muse"], {
    cwd: repoDir,
    input: JSON.stringify({
      hook_event_name: "PreToolUse",
      tool_name: "write_file",
      tool_input: {},
      cwd: repoDir,
    }),
  });
  expect(museDenied.status).toBe(0);
  expect(museDenied.stdout).toContain('"permissionDecision":"deny"');
}

async function verifyServeViewerAndHook(
  repoDir: string,
  mcpPort: number,
  viewerPort: number,
): Promise<void> {
  const client = new Client({ name: "cli-e2e", version: "0.0.0" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${String(mcpPort)}/mcp`)),
  );
  try {
    await client.callTool({ name: "ramune_start", arguments: { goal: "CLI E2E" } });
    assertActiveHookDenied(repoDir);
    await verifyViewerResponses(viewerPort);
    await client.callTool({ name: "ramune_end", arguments: {} });
  } finally {
    await client.close();
  }
}

describe("ramune CLI: --help / --version", () => {
  let repoDir: string;

  beforeEach(() => {
    repoDir = createTempGitRepo();
  });

  afterEach(() => {
    fs.rmSync(repoDir, { recursive: true, force: true });
  });

  it("--version と --help が正常終了する", () => {
    expect.hasAssertions();
    const ver = runCli(["--version"], { cwd: repoDir });
    expect(ver.status).toBe(0);
    expect(ver.stdout.trim()).toBe("0.1.0");

    const help = runCli(["--help"], { cwd: repoDir });
    expect(help.status).toBe(0);
    expect(help.stdout).toContain("Usage: ramune");
  });
});

describe("ramune CLI: init / status", () => {
  let repoDir: string;

  beforeEach(() => {
    repoDir = createTempGitRepo();
  });

  afterEach(() => {
    fs.rmSync(repoDir, { recursive: true, force: true });
  });

  it("init は既存 .mcp.json を保持しつつ設定・hook・agent を冪等に生成する", () => {
    expect.hasAssertions();
    const existing = { mcpServers: { other: { type: "http", url: "http://localhost:3000/mcp" } } };
    fs.writeFileSync(path.join(repoDir, ".mcp.json"), JSON.stringify(existing));
    expect(runCli(["init", "--verify", "pnpm test"], { cwd: repoDir }).status).toBe(0);
    const mcp = mcpConfigSchema.parse(
      JSON.parse(fs.readFileSync(path.join(repoDir, ".mcp.json"), "utf-8")),
    );
    expect(mcp.mcpServers).toStrictEqual({
      ...existing.mcpServers,
      ramune: { type: "stdio", command: "ramune", args: ["mcp"] },
    });
    expect(fs.readFileSync(path.join(repoDir, ".claude/settings.json"), "utf-8")).toContain(
      '"command": "ramune hook claude"',
    );
    expect(fs.readFileSync(path.join(repoDir, ".claude/agents/integrator.md"), "utf-8")).toContain(
      "Agent,",
    );
    expect(runCli(["init", "--verify", "pnpm test"], { cwd: repoDir }).status).toBe(0);
  });

  it("status は init 済みの非稼働グラフを報告する", () => {
    expect.hasAssertions();
    expect(runCli(["init", "--verify", "pnpm test"], { cwd: repoDir }).status).toBe(0);
    const status = runCli(["status"], { cwd: repoDir });
    expect(status.status).toBe(0);
    expect(status.stdout).toContain("非稼働");
  });
});

describe("ramune CLI: inactive hook", () => {
  let repoDir: string;

  beforeEach(() => {
    repoDir = createTempGitRepo();
  });

  afterEach(() => {
    fs.rmSync(repoDir, { recursive: true, force: true });
  });

  it("hook claude / antigravity は非稼働時に空出力で終了 0 を返す", () => {
    expect.hasAssertions();
    const claude = runCli(["hook", "claude"], {
      cwd: repoDir,
      input: JSON.stringify({ tool_name: "Write", tool_input: {}, cwd: repoDir }),
    });
    expect(claude.status).toBe(0);
    expect(claude.stdout).toBe("");

    const agy = runCli(["hook", "antigravity"], {
      cwd: repoDir,
      input: JSON.stringify({
        agent_action_name: "pre_run_command",
        tool_info: { tool_name: "write_to_file", arguments: {} },
      }),
    });
    expect(agy.status).toBe(0);
  });
});

describe("ramune CLI: serve + viewer + active hook", () => {
  let repoDir: string;
  const children: ChildProcess[] = [];

  beforeEach(() => {
    repoDir = createTempGitRepo();
  });

  afterEach(() => {
    for (const child of children) {
      child.kill("SIGTERM");
    }
    children.length = 0;
    fs.rmSync(repoDir, { recursive: true, force: true });
  });

  it("serve で起動し MCP 経由の start/read/end と viewer 配信、稼働時 hook 拒否が動く", async () => {
    expect.hasAssertions();
    const mcpPort = await findFreePort();
    const viewerPort = await findFreePort();
    expect(runCli(["init", "--verify", "pnpm test"], { cwd: repoDir }).status).toBe(0);

    const serveProc = spawn("node", [CLI_ENTRY, "serve", "--port", String(mcpPort)], {
      cwd: repoDir,
    });
    const viewerProc = spawn("node", [CLI_ENTRY, "viewer", "--port", String(viewerPort)], {
      cwd: repoDir,
    });
    children.push(serveProc, viewerProc);
    await Promise.all([
      waitForOutput(serveProc, /listening on/u),
      waitForOutput(viewerProc, /listening on/u),
    ]);

    await verifyServeViewerAndHook(repoDir, mcpPort, viewerPort);
  });
});
