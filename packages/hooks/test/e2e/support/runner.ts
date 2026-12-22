import childProcess from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import {
  parseAntigravityResponse,
  parseClaudeResponse,
  parseCodexResponse,
  parseMuseResponse,
} from "./schemas.ts";

export {
  buildAntigravityInput,
  buildClaudeInput,
  buildCodexInput,
  buildMuseInput,
} from "./input-builders.ts";

const HOOKS_SRC_DIR = path.resolve(import.meta.dirname, "../../../src");

export type ClientType = "claude" | "antigravity" | "codex" | "muse";

export interface ExecutionResult {
  readonly stdout: string;
  readonly stderr: string;
  readonly exitCode: number | null;
  readonly decision: "allow" | "deny";
  readonly reason?: string | undefined;
}

function candidateEntrypoints(client: ClientType): readonly string[] {
  switch (client) {
    case "claude": {
      return [
        path.join(HOOKS_SRC_DIR, "adapters/claude/main.ts"),
        path.join(HOOKS_SRC_DIR, "adapters/claude/cli.ts"),
        path.join(HOOKS_SRC_DIR, "adapters/claude/index.ts"),
        path.join(HOOKS_SRC_DIR, "pre-tool-use.ts"),
      ];
    }
    case "antigravity": {
      return [
        path.join(HOOKS_SRC_DIR, "adapters/antigravity/main.ts"),
        path.join(HOOKS_SRC_DIR, "adapters/antigravity/cli.ts"),
        path.join(HOOKS_SRC_DIR, "adapters/antigravity/index.ts"),
      ];
    }
    case "codex": {
      return [
        path.join(HOOKS_SRC_DIR, "adapters/codex/main.ts"),
        path.join(HOOKS_SRC_DIR, "adapters/codex/cli.ts"),
        path.join(HOOKS_SRC_DIR, "adapters/codex/index.ts"),
      ];
    }
    case "muse": {
      return [
        path.join(HOOKS_SRC_DIR, "adapters/muse/main.ts"),
        path.join(HOOKS_SRC_DIR, "adapters/muse/cli.ts"),
        path.join(HOOKS_SRC_DIR, "adapters/muse/index.ts"),
      ];
    }
    default: {
      return [];
    }
  }
}

export function resolveAdapterEntrypoint(client: ClientType): string {
  const candidates = candidateEntrypoints(client);
  const found = candidates.find((candidate) => fs.existsSync(candidate));
  if (found !== undefined) {
    return found;
  }
  return path.join(HOOKS_SRC_DIR, `adapters/${client}/main.ts`);
}

function parseOutput(
  client: ClientType,
  stdout: string,
): { decision: "allow" | "deny"; reason?: string } {
  switch (client) {
    case "claude": {
      return parseClaudeResponse(stdout);
    }
    case "antigravity": {
      return parseAntigravityResponse(stdout);
    }
    case "codex": {
      return parseCodexResponse(stdout);
    }
    case "muse": {
      return parseMuseResponse(stdout);
    }
    default: {
      throw new Error(`Unsupported client type: ${String(client)}`);
    }
  }
}

export function runHookSubprocess(
  client: ClientType,
  rawStdin: string,
  cwd: string,
): ExecutionResult {
  const entrypoint = resolveAdapterEntrypoint(client);

  const result = childProcess.spawnSync(process.execPath, [entrypoint], {
    input: rawStdin,
    cwd,
    encoding: "utf-8",
    timeout: 10_000,
  });

  const stdout = result.stdout ?? "";
  const stderr = result.stderr ?? "";
  const exitCode = result.status;
  const parsed = parseOutput(client, stdout);

  return {
    stdout,
    stderr,
    exitCode,
    decision: parsed.decision,
    reason: parsed.reason,
  };
}
