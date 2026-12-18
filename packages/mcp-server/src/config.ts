// ramune.config.json の読み込み境界（fail-fast）。既定値へのフォールバックは持たない。
// oxlint-disable-next-line import/no-nodejs-modules -- main.ts / store.ts と同じ境界設定ファイル読込
import fs from "node:fs/promises";
// oxlint-disable-next-line import/no-nodejs-modules -- 上のコメント参照
import path from "node:path";
import { z } from "zod";
import { verificationCommandSchema, type VerificationCommand } from "@ramune/graph";
import { isErrnoException } from "./is-errno-exception.ts";
import { RamuneConfigCorruptedError } from "./ramune-config-corrupted-error.ts";
import { RamuneConfigNotFoundError } from "./ramune-config-not-found-error.ts";

export const RAMUNE_CONFIG_RELATIVE_PATH = "ramune.config.json";

export const ramuneConfigSchema = z.strictObject({
  verificationCommand: verificationCommandSchema,
});

export interface RamuneConfig {
  readonly verificationCommand: VerificationCommand;
}

export function parseRamuneConfig(rawJson: string, filePath: string): RamuneConfig {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch (error) {
    throw new RamuneConfigCorruptedError(
      filePath,
      error instanceof Error ? error.message : String(error),
    );
  }
  const result = ramuneConfigSchema.safeParse(parsed);
  if (!result.success) {
    throw new RamuneConfigCorruptedError(filePath, z.prettifyError(result.error));
  }
  return result.data;
}

export async function loadRamuneConfig(repositoryRoot: string): Promise<RamuneConfig> {
  const filePath = path.join(repositoryRoot, RAMUNE_CONFIG_RELATIVE_PATH);
  let rawJson: string;
  try {
    rawJson = await fs.readFile(filePath, "utf-8");
  } catch (error) {
    if (isErrnoException(error) && error.code === "ENOENT") {
      throw new RamuneConfigNotFoundError(filePath);
    }
    throw error;
  }
  return parseRamuneConfig(rawJson, filePath);
}
