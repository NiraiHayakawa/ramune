// oxlint-disable-next-line import/no-nodejs-modules -- CLI init command
import fs from "node:fs/promises";
// oxlint-disable-next-line import/no-nodejs-modules -- CLI init command
import path from "node:path";
// oxlint-disable-next-line import/no-nodejs-modules -- CLI init command
import process from "node:process";
import { z } from "zod";
import { jsonValueSchema, type JsonValue, type VerificationCommand } from "@ramune/graph";
import { resolveCanonicalRepositoryRoot } from "@ramune/hooks/core";
import { RAMUNE_CONFIG_RELATIVE_PATH } from "@ramune/mcp-server";
import { parseInitArgs } from "../args.ts";
import {
  buildAntigravityPolicyGate,
  buildClaudeHookEntry,
  buildCodexHookEntry,
  renderIntegratorAgent,
  renderPlannerAgent,
  renderWorkerAgent,
} from "./init-templates.ts";
import {
  buildMuseHookEntry,
  renderMuseIntegratorAgent,
  renderMusePlannerAgent,
  renderMuseWorkerAgent,
} from "./muse-templates.ts";

const enoentSchema = z.looseObject({ code: z.literal("ENOENT") });
const jsonObjectSchema = z.record(z.string(), jsonValueSchema);
const matcherEntrySchema = z.looseObject({ matcher: z.string().optional() });
const jsonObjectArraySchema = z.array(jsonObjectSchema);

type JsonObject = z.infer<typeof jsonObjectSchema>;

async function readTextIfPresent(filePath: string): Promise<string | undefined> {
  try {
    return await fs.readFile(filePath, "utf-8");
  } catch (error) {
    if (error instanceof Error && enoentSchema.safeParse(error).success) {
      return undefined;
    }
    throw error;
  }
}

async function readJsonObjectOrEmpty(filePath: string): Promise<JsonObject> {
  const raw = await readTextIfPresent(filePath);
  if (raw === undefined) {
    return {};
  }
  const parsed: unknown = JSON.parse(raw);
  return jsonObjectSchema.parse(parsed);
}

async function writeTextFile(filePath: string, content: string): Promise<void> {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, content, "utf-8");
}

async function writeJsonFile(filePath: string, value: JsonObject): Promise<void> {
  await writeTextFile(filePath, `${JSON.stringify(value, null, 2)}\n`);
}

function isRamuneHookEntry(entry: JsonObject): boolean {
  const parsed = matcherEntrySchema.safeParse(entry);
  return parsed.success && (parsed.data.matcher?.includes("ramune") ?? false);
}

function replaceRamuneHookEntry(
  existing: JsonValue | undefined,
  replacement: JsonObject,
): JsonObject[] {
  const list = existing === undefined ? [] : jsonObjectArraySchema.parse(existing);
  const kept = list.filter((entry) => !isRamuneHookEntry(entry));
  return [...kept, replacement];
}

async function updateGitignore(root: string): Promise<void> {
  const filePath = path.join(root, ".gitignore");
  const raw = (await readTextIfPresent(filePath)) ?? "";
  const lines = new Set(raw.split(/\r?\n/u).map((line) => line.trim()));
  if (lines.has(".ramune/") || lines.has(".ramune")) {
    return;
  }
  const prefix = raw.length === 0 || raw.endsWith("\n") ? raw : `${raw}\n`;
  await writeTextFile(filePath, `${prefix}.ramune/\n`);
}

async function updateMcpJson(root: string): Promise<void> {
  const filePath = path.join(root, ".mcp.json");
  const current = await readJsonObjectOrEmpty(filePath);
  const servers =
    current["mcpServers"] === undefined ? {} : jsonObjectSchema.parse(current["mcpServers"]);
  await writeJsonFile(filePath, {
    ...current,
    mcpServers: {
      ...servers,
      ramune: { type: "stdio", command: "ramune", args: ["mcp"] },
    },
  });
}

async function updatePreToolUseHooksFile(filePath: string, replacement: JsonObject): Promise<void> {
  const current = await readJsonObjectOrEmpty(filePath);
  const hooks = current["hooks"] === undefined ? {} : jsonObjectSchema.parse(current["hooks"]);
  const nextPreTool = replaceRamuneHookEntry(hooks["PreToolUse"], replacement);
  await writeJsonFile(filePath, {
    ...current,
    hooks: { ...hooks, PreToolUse: nextPreTool },
  });
}

async function updateClaudeSettings(root: string): Promise<void> {
  await updatePreToolUseHooksFile(path.join(root, ".claude/settings.json"), buildClaudeHookEntry());
}

async function updateAntigravityHooks(root: string): Promise<void> {
  const filePath = path.join(root, ".agents/hooks.json");
  const current = await readJsonObjectOrEmpty(filePath);
  await writeJsonFile(filePath, {
    ...current,
    "ramune-policy-gate": buildAntigravityPolicyGate(),
  });
}

async function updateCodexHooks(root: string): Promise<void> {
  await updatePreToolUseHooksFile(path.join(root, ".codex/hooks.json"), buildCodexHookEntry());
}

async function updateMuseHooks(root: string): Promise<void> {
  await updatePreToolUseHooksFile(path.join(root, ".muse/hooks.json"), buildMuseHookEntry());
}

async function writeAgentDefinitions(
  root: string,
  verificationCommand: VerificationCommand,
): Promise<void> {
  await Promise.all([
    writeTextFile(path.join(root, ".claude/agents/planner.md"), renderPlannerAgent()),
    writeTextFile(
      path.join(root, ".claude/agents/worker.md"),
      renderWorkerAgent(verificationCommand),
    ),
    writeTextFile(
      path.join(root, ".claude/agents/integrator.md"),
      renderIntegratorAgent(verificationCommand),
    ),
    writeTextFile(path.join(root, ".agents/agents/planner.md"), renderMusePlannerAgent()),
    writeTextFile(
      path.join(root, ".agents/agents/worker.md"),
      renderMuseWorkerAgent(verificationCommand),
    ),
    writeTextFile(
      path.join(root, ".agents/agents/integrator.md"),
      renderMuseIntegratorAgent(verificationCommand),
    ),
  ]);
}

export async function runInitCommand(args: readonly string[]): Promise<void> {
  const { verificationCommand, cwd } = parseInitArgs(args);
  const root = resolveCanonicalRepositoryRoot(cwd ?? process.cwd());

  await Promise.all([
    writeJsonFile(path.join(root, RAMUNE_CONFIG_RELATIVE_PATH), {
      verificationCommand: [...verificationCommand],
    }),
    updateGitignore(root),
    updateMcpJson(root),
    updateClaudeSettings(root),
    updateAntigravityHooks(root),
    updateCodexHooks(root),
    updateMuseHooks(root),
    writeAgentDefinitions(root, verificationCommand),
  ]);

  process.stdout.write(`Initialized ramune in ${root}\n`);
}
