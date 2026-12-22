/**
 * Claude Code PreToolUse hook 入力スキーマとパーサ。
 */
import { parsePreToolUsePayload, type PreToolUsePayload } from "../../core/hook-event-input.ts";

export class ClaudeInputParseError extends Error {
  constructor(reason: string) {
    super(`Claude PreToolUse hook 入力の解析に失敗しました: ${reason}`);
    this.name = "ClaudeInputParseError";
  }
}

export type ClaudeInput = PreToolUsePayload;

export function parseClaudeInput(raw: string): ClaudeInput {
  return parsePreToolUsePayload(raw, (reason) => new ClaudeInputParseError(reason));
}
