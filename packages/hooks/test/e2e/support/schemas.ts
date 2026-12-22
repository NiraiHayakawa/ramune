import { z } from "zod";

const HookSpecificDenySchema = z.looseObject({
  hookSpecificOutput: z.looseObject({
    hookEventName: z.literal("PreToolUse"),
    permissionDecision: z.literal("deny"),
    permissionDecisionReason: z.string().min(1),
  }),
});

const AntigravityDenySchema = z.looseObject({
  decision: z.literal("deny"),
  reason: z.string().min(1),
});

const AntigravityAllowSchema = z.looseObject({
  decision: z.literal("allow"),
});

const AntigravityOutputSchema = z.union([
  AntigravityAllowSchema,
  AntigravityDenySchema,
  z.looseObject({}),
]);

export type ParsedResponse =
  | { readonly decision: "allow" }
  | { readonly decision: "deny"; readonly reason: string };

function decodeHookSpecificJson(trimmed: string, allowEmptyObject: boolean): ParsedResponse {
  const parsed: unknown = JSON.parse(trimmed);
  const deny = allowEmptyObject
    ? HookSpecificDenySchema.safeParse(parsed)
    : { success: true as const, data: HookSpecificDenySchema.parse(parsed) };
  if (deny.success) {
    return {
      decision: "deny",
      reason: deny.data.hookSpecificOutput.permissionDecisionReason,
    };
  }
  z.looseObject({}).parse(parsed);
  return { decision: "allow" };
}

function parseHookSpecificResponse(
  stdout: string,
  clientLabel: string,
  allowEmptyObject: boolean,
): ParsedResponse {
  const trimmed = stdout.trim();
  if (trimmed.length === 0) {
    return { decision: "allow" };
  }
  try {
    return decodeHookSpecificJson(trimmed, allowEmptyObject);
  } catch (error) {
    throw new Error(`${clientLabel} output did not match expected schema: ${stdout}`, {
      cause: error,
    });
  }
}

export function parseClaudeResponse(stdout: string): ParsedResponse {
  return parseHookSpecificResponse(stdout, "Claude", false);
}

function resolveDecisionFromPayload(validated: {
  readonly decision?: string;
  readonly reason?: string;
}): ParsedResponse {
  if (validated.decision === "deny" && validated.reason !== undefined) {
    return { decision: "deny", reason: validated.reason };
  }
  return { decision: "allow" };
}

export function parseAntigravityResponse(stdout: string): ParsedResponse {
  const trimmed = stdout.trim();
  if (trimmed.length === 0) {
    return { decision: "allow" };
  }

  try {
    const parsed: unknown = JSON.parse(trimmed);
    const validated = AntigravityOutputSchema.parse(parsed);
    return resolveDecisionFromPayload(validated);
  } catch (error) {
    throw new Error(`Antigravity output did not match expected schema: ${stdout}`, {
      cause: error,
    });
  }
}

export function parseCodexResponse(stdout: string): ParsedResponse {
  return parseHookSpecificResponse(stdout, "Codex", true);
}

export function parseMuseResponse(stdout: string): ParsedResponse {
  return parseHookSpecificResponse(stdout, "Muse", false);
}
