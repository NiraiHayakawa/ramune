export interface PreToolUsePayload {
  readonly toolName: string;
  readonly agentId?: string | undefined;
  readonly agentType?: string | undefined;
  readonly hookEventName?: string | undefined;
  readonly sessionId?: string | undefined;
}

export interface RawPreToolUseInput {
  readonly hook_event_name?: unknown;
  readonly tool_name?: unknown;
  readonly agent_id?: unknown;
  readonly agent_type?: unknown;
  readonly session_id?: unknown;
}

// oxlint-disable-next-line anti-slop/no-unknown-parameters, anti-slop/no-unsafe-dictionary-type -- 境界での型ガード
function isPlainObject(value: unknown): value is Record<string, unknown> {
  // oxlint-disable-next-line anti-slop/no-runtime-typeof -- 依存ゼロ制約（ADR 0004）
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function readOptionalText(
  payload: RawPreToolUseInput,
  field: keyof RawPreToolUseInput,
  createError: (reason: string) => Error,
): string | undefined {
  const value = payload[field];
  if (value === undefined) {
    return undefined;
  }
  // oxlint-disable-next-line anti-slop/no-runtime-typeof -- 依存ゼロ制約（ADR 0004）
  if (typeof value !== "string") {
    throw createError(`${field} が文字列以外の型で存在します`);
  }
  return value;
}

function parseRawJsonObject(
  raw: string,
  createError: (reason: string) => Error,
): RawPreToolUseInput {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw createError(`stdin が JSON として解析できません（${String(error)}）`);
  }
  if (!isPlainObject(parsed)) {
    throw createError("stdin の JSON がオブジェクトではありません");
  }
  return parsed;
}

export function parsePreToolUsePayload(
  raw: string,
  createError: (reason: string) => Error,
): PreToolUsePayload {
  const fields = parseRawJsonObject(raw, createError);
  if (fields.hook_event_name !== "PreToolUse") {
    throw createError(
      `hook_event_name が "PreToolUse" ではありません（実際: ${JSON.stringify(fields.hook_event_name)}）`,
    );
  }
  const toolName = fields.tool_name;
  // oxlint-disable-next-line anti-slop/no-runtime-typeof -- 依存ゼロ制約（ADR 0004）
  if (typeof toolName !== "string" || toolName.length === 0) {
    throw createError("tool_name が非空文字列として存在しません");
  }
  return {
    toolName,
    agentId: readOptionalText(fields, "agent_id", createError),
    agentType: readOptionalText(fields, "agent_type", createError),
    hookEventName: "PreToolUse",
    sessionId: readOptionalText(fields, "session_id", createError),
  };
}
