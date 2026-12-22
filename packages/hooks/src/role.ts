/**
 * PreToolUse フックのロール判定 shim。
 * core/role.ts と adapters/claude/ へ委譲する。
 */
export type { Role } from "./core/role.ts";

export {
  ClaudeInputParseError as HookInputParseError,
  parseClaudeInput as parsePreToolUseHookInput,
  resolveClaudeRole as determineRole,
  type ClaudeInput as PreToolUseHookInput,
} from "./adapters/claude/index.ts";

export type { RawPreToolUseInput } from "./core/hook-event-input.ts";
