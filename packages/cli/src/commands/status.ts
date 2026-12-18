// oxlint-disable-next-line import/no-nodejs-modules -- CLI status command
import fs from "node:fs/promises";
// oxlint-disable-next-line import/no-nodejs-modules -- CLI status command
import path from "node:path";
// oxlint-disable-next-line import/no-nodejs-modules -- CLI status command
import process from "node:process";
import { z } from "zod";
import { GRAPH_FILE_RELATIVE_PATH, parseGraph, type GraphV2 } from "@ramune/graph";
import { resolveCanonicalRepositoryRoot } from "@ramune/hooks/core";
import { parseCwdOnlyArgs } from "../args.ts";

const enoentSchema = z.looseObject({ code: z.literal("ENOENT") });

function printSummary(graph: GraphV2): void {
  const active = graph.session.state === "active";
  const lines = [`ramune: ${active ? "稼働中" : "非稼働"}`];
  if (active) {
    lines.push(`runId: ${graph.session.runId}`, `epoch: ${String(graph.session.epoch)}`);
  }
  lines.push(
    `revision: ${String(graph.revision)}`,
    `verificationCommand: ${graph.verificationCommand.join(" ")}`,
    `goal: ${graph.goal}`,
    `nodes: ${String(graph.nodes.length)}`,
  );
  process.stdout.write(`${lines.join("\n")}\n`);
}

async function readRawGraph(filePath: string): Promise<string | undefined> {
  try {
    return await fs.readFile(filePath, "utf-8");
  } catch (error) {
    if (error instanceof Error && enoentSchema.safeParse(error).success) {
      return undefined;
    }
    throw error;
  }
}

function renderGraphStatus(filePath: string, raw: string | undefined): void {
  if (raw === undefined) {
    process.stdout.write(`ramune: 非稼働(${filePath} が存在しない。ramune_start で開始できる)\n`);
    return;
  }
  try {
    printSummary(parseGraph(raw));
  } catch (error) {
    if (error instanceof z.ZodError) {
      process.stdout.write(
        `ramune: 判定不能(${filePath} の内容が version / goal / nodes / session.state の形を満たさない)\n`,
      );
      process.exitCode = 1;
      return;
    }
    throw error;
  }
}

export async function runStatusCommand(args: readonly string[]): Promise<void> {
  const { cwd } = parseCwdOnlyArgs(args);
  const repositoryRoot = resolveCanonicalRepositoryRoot(cwd ?? process.cwd());
  const filePath = path.join(repositoryRoot, GRAPH_FILE_RELATIVE_PATH);
  renderGraphStatus(filePath, await readRawGraph(filePath));
}
