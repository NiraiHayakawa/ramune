import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { setTimeout as delay } from "node:timers/promises";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";

const CLI_ENTRY = path.resolve(import.meta.dirname, "../dist/cli.mjs");
const EXPECTED_TOOL_COUNT = 13;
const OWNER_FILE_REL = ".ramune/server-owner.json";
const STOP_POLL_INTERVAL_MS = 20;
const STOP_TIMEOUT_MS = 2000;

const ownerMarkerSchema = z.object({
  pid: z.number(),
  port: z.number(),
  repositoryRoot: z.string(),
  startedAt: z.string(),
});

const toolTextResultSchema = z.looseObject({
  isError: z.boolean().optional(),
  content: z.array(z.looseObject({ type: z.literal("text"), text: z.string() })),
});

type OwnerMarker = z.infer<typeof ownerMarkerSchema>;

function runCli(args: readonly string[], cwd: string) {
  return spawnSync(process.execPath, [CLI_ENTRY, ...args], { cwd, encoding: "utf-8" });
}

function runGit(args: readonly string[], cwd: string): void {
  const result = spawnSync("git", [...args], { cwd, encoding: "utf-8" });
  if (result.status !== 0) {
    throw new Error(`git ${args.join(" ")} failed: ${result.stderr}`);
  }
}

function createTempGitRepo(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  runGit(["init", "-b", "main"], dir);
  return fs.realpathSync(dir);
}

function commitInitialFile(repoDir: string): void {
  runGit(["config", "user.email", "test@example.com"], repoDir);
  runGit(["config", "user.name", "Test User"], repoDir);
  fs.writeFileSync(path.join(repoDir, "README.md"), "init\n");
  runGit(["add", "README.md"], repoDir);
  runGit(["commit", "-m", "init"], repoDir);
}

function readOwnerMarker(repoDir: string): OwnerMarker {
  const raw = fs.readFileSync(path.join(repoDir, OWNER_FILE_REL), "utf-8");
  return ownerMarkerSchema.parse(JSON.parse(raw));
}

function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

async function stopDaemonIfRunning(repoDir: string): Promise<void> {
  const markerPath = path.join(repoDir, OWNER_FILE_REL);
  if (!fs.existsSync(markerPath)) {
    return;
  }
  const marker = ownerMarkerSchema.safeParse(JSON.parse(fs.readFileSync(markerPath, "utf-8")));
  if (!marker.success || !isAlive(marker.data.pid)) {
    return;
  }
  process.kill(marker.data.pid, "SIGTERM");
  const deadline = Date.now() + STOP_TIMEOUT_MS;
  while (isAlive(marker.data.pid) && Date.now() < deadline) {
    // oxlint-disable-next-line no-await-in-loop -- sequential polling until daemon exits
    await delay(STOP_POLL_INTERVAL_MS);
  }
}

async function connectMcpCli(cwd: string): Promise<Client> {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [CLI_ENTRY, "mcp"],
    cwd,
  });
  const client = new Client({ name: "ramune-cli-mcp-test", version: "0.0.0" });
  await client.connect(transport);
  return client;
}

async function cleanupFixture(clients: Client[], tempDirs: string[]): Promise<void> {
  await Promise.all(
    clients.map(async (client) => {
      await client.close();
    }),
  );
  clients.length = 0;
  await Promise.all(
    tempDirs.map(async (dir) => {
      await stopDaemonIfRunning(dir);
      fs.rmSync(dir, { recursive: true, force: true });
    }),
  );
  tempDirs.length = 0;
}

function initRepo(repoDir: string): void {
  const result = runCli(["init", "--verify", "pnpm test"], repoDir);
  if (result.status !== 0) {
    throw new Error(`ramune init failed: ${result.stderr}`);
  }
}

async function callStartAndVerify(client: Client, repoDir: string, goal: string) {
  const result = toolTextResultSchema.parse(
    await client.callTool({ name: "ramune_start", arguments: { goal } }),
  );
  expect(result.isError).toBeUndefined();
  const owner = readOwnerMarker(repoDir);
  expect(isAlive(owner.pid)).toBe(true);
  return owner;
}

describe("ramune CLI: serve port flags", () => {
  it("requires exactly one of --port or --ephemeral-port", () => {
    expect.hasAssertions();
    const tempDir = createTempGitRepo("ramune-serve-args-");
    try {
      expect(runCli(["serve"], tempDir).status).toBe(1);
      expect(runCli(["serve", "--port", "8642", "--ephemeral-port"], tempDir).status).toBe(1);
      expect(runCli(["init", "--verify", "pnpm test", "--port", "8642"], tempDir).status).toBe(1);
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });
});

describe("ramune CLI: mcp stdio proxy uninitialized behavior", () => {
  const tempDirs: string[] = [];
  const clients: Client[] = [];

  afterEach(async () => {
    await cleanupFixture(clients, tempDirs);
  });

  it("exposes 13 tools and fails fast on tool calls in non-git directories", async () => {
    expect.hasAssertions();
    const nonGitDir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "ramune-nongit-")));
    tempDirs.push(nonGitDir);
    const client = await connectMcpCli(nonGitDir);
    clients.push(client);
    const list = await client.listTools();
    expect(list.tools).toHaveLength(EXPECTED_TOOL_COUNT);
    const result = toolTextResultSchema.parse(
      await client.callTool({ name: "ramune_read_graph", arguments: {} }),
    );
    expect(result.isError).toBe(true);
    expect(result.content[0]?.text).toContain("git リポジトリ");
  });

  it("fails fast until init runs, then auto-starts daemon in the same session", async () => {
    expect.hasAssertions();
    const repo = createTempGitRepo("ramune-mcp-init-");
    tempDirs.push(repo);
    const client = await connectMcpCli(repo);
    clients.push(client);
    const uninit = toolTextResultSchema.parse(
      await client.callTool({ name: "ramune_start", arguments: { goal: "before-init" } }),
    );
    expect(uninit.isError).toBe(true);
    expect(uninit.content[0]?.text).toContain("ramune.config.json");
    initRepo(repo);
    await callStartAndVerify(client, repo, "auto-started via stdio");
  });
});

function setupRepoWithWorktree() {
  const repoA = createTempGitRepo("ramune-mcp-a-");
  const wtDir = path.join(os.tmpdir(), `ramune-mcp-wt-${String(Date.now())}`);
  commitInitialFile(repoA);
  runGit(["worktree", "add", wtDir, "-b", "wt-test"], repoA);
  initRepo(repoA);
  return { repoA, wtDir };
}

function setupTwoInitializedRepos(): readonly [string, string] {
  const repoA = createTempGitRepo("ramune-mcp-iso-a-");
  const repoB = createTempGitRepo("ramune-mcp-iso-b-");
  initRepo(repoA);
  initRepo(repoB);
  return [repoA, repoB];
}

describe("ramune CLI: mcp daemon sharing and isolation", () => {
  const tempDirs: string[] = [];
  const clients: Client[] = [];

  afterEach(async () => {
    await cleanupFixture(clients, tempDirs);
  });

  it("shares a single writer daemon across canonical repo and linked worktree", async () => {
    expect.hasAssertions();
    const { repoA, wtDir } = setupRepoWithWorktree();
    tempDirs.push(repoA, wtDir);
    const [clientA, clientWt] = await Promise.all([connectMcpCli(repoA), connectMcpCli(wtDir)]);
    clients.push(clientA, clientWt);
    const ownerA = await callStartAndVerify(clientA, repoA, "shared-goal");
    const wtRead = toolTextResultSchema.parse(
      await clientWt.callTool({ name: "ramune_read_graph", arguments: {} }),
    );
    expect(wtRead.content[0]?.text).toContain("shared-goal");
    expect(readOwnerMarker(repoA)).toStrictEqual(ownerA);
  });

  it("isolates concurrent daemons for distinct repositories", async () => {
    expect.hasAssertions();
    const [repoA, repoB] = setupTwoInitializedRepos();
    tempDirs.push(repoA, repoB);
    const [clientA, clientB] = await Promise.all([connectMcpCli(repoA), connectMcpCli(repoB)]);
    clients.push(clientA, clientB);
    const [ownerA, ownerB] = await Promise.all([
      callStartAndVerify(clientA, repoA, "goal-a"),
      callStartAndVerify(clientB, repoB, "goal-b"),
    ]);
    expect(ownerB.pid).not.toBe(ownerA.pid);
    expect(ownerB.port).not.toBe(ownerA.port);
  });
});
