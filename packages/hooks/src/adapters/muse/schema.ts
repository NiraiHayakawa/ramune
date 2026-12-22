import { parsePreToolUsePayload, type PreToolUsePayload } from "../../core/hook-event-input.ts";

export class MuseInputParseError extends Error {
  constructor(reason: string) {
    super(`Muse PreToolUse hook 入力の解析に失敗しました: ${reason}`);
    this.name = "MuseInputParseError";
  }
}

export type MuseInput = PreToolUsePayload;

export function parseMuseInput(raw: string): MuseInput {
  return parsePreToolUsePayload(raw, (reason) => new MuseInputParseError(reason));
}
