import type { ActionType } from "./actions.ts";
import { isRamuneModeActive } from "./mode.ts";
import { evaluatePolicy, type Decision } from "./policy.ts";
import type { Role } from "./role.ts";

export interface PreToolUsePipeline<TParsed> {
  readonly clientLabel: string;
  readonly parseInput: (rawInput: string) => TParsed;
  readonly resolveRole: (input: TParsed) => Role;
  readonly extractToolName: (input: TParsed) => string;
  readonly mapToolToAction: (toolName: string) => ActionType;
  readonly formatAllow: () => string;
  readonly formatDeny: (reason: string) => string;
  readonly formatDecision: (decision: Decision) => string;
}

function evaluateActivePipeline<TParsed>(
  pipeline: PreToolUsePipeline<TParsed>,
  rawInput: string,
): string {
  try {
    const parsed = pipeline.parseInput(rawInput);
    const role = pipeline.resolveRole(parsed);
    const action = pipeline.mapToolToAction(pipeline.extractToolName(parsed));
    return pipeline.formatDecision(evaluatePolicy(action, role));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return pipeline.formatDeny(
      `ramune hooks (${pipeline.clientLabel}) はこのツール呼び出しを安全に判定できませんでした。` +
        `安全側に倒して拒否します。原因: ${message}`,
    );
  }
}

export function executePreToolUseHook<TParsed>(
  pipeline: PreToolUsePipeline<TParsed>,
  rawInput: string,
  cwd?: string,
): string {
  const workingDirectory = cwd ?? process.cwd();
  try {
    return isRamuneModeActive(workingDirectory)
      ? evaluateActivePipeline(pipeline, rawInput)
      : pipeline.formatAllow();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return pipeline.formatDeny(
      `ramune モードの稼働/非稼働を判定できませんでした。安全側に倒して拒否します。原因: ${message}`,
    );
  }
}

async function readStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), "utf-8"));
  }
  return Buffer.concat(chunks).toString("utf-8");
}

export interface PreToolUseCliOptions {
  readonly clientLabel: string;
  readonly runHook: (rawInput: string, cwd: string) => string;
  readonly formatDeny: (reason: string) => string;
}

export async function runPreToolUseCli(options: PreToolUseCliOptions): Promise<void> {
  let raw: string;
  try {
    raw = await readStdin();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    process.stdout.write(
      options.formatDeny(
        `ramune hooks (${options.clientLabel}) は stdin を読み取れませんでした。安全側に倒して拒否します。原因: ${message}`,
      ),
    );
    return;
  }

  const output = options.runHook(raw, process.cwd());
  if (output.length > 0) {
    process.stdout.write(output);
  }
}
