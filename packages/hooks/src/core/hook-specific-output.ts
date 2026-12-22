/**
 * PreToolUse hookSpecificOutput wire contract フォーマッタ。
 * Claude Code / Codex CLI / Muse Code が共通で採用する出力契約。
 * - 許可: 空の stdout（通常の permission flow に委ねる）
 * - 拒否: hookSpecificOutput.permissionDecision = "deny"
 */
import type { Decision } from "./policy.ts";

export function formatHookSpecificAllow(): string {
  return "";
}

export function formatHookSpecificDeny(reason: string): string {
  return JSON.stringify({
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "deny",
      permissionDecisionReason: reason,
    },
  });
}

export function formatHookSpecificDecision(decision: Decision): string {
  return decision.decision === "deny"
    ? formatHookSpecificDeny(decision.reason)
    : formatHookSpecificAllow();
}
