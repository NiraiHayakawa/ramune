import type { ClaudeInput } from "../../../src/adapters/claude/schema.ts";

export type ClaudeInputOptions = Partial<ClaudeInput> & {
  readonly extraPayload?: object | undefined;
};

interface ClaudePayload {
  hook_event_name: string;
  tool_name: string;
  session_id: string;
  permission_mode: string;
  agent_type?: string | undefined;
  agent_id?: string | undefined;
}

export function buildClaudeInput(options: ClaudeInputOptions = {}): string {
  const payload: ClaudePayload = {
    hook_event_name: options.hookEventName ?? "PreToolUse",
    tool_name: options.toolName ?? "Edit",
    session_id: options.sessionId ?? "test-session-123",
    permission_mode: "auto",
    agent_type: options.agentType,
    agent_id: options.agentId,
    ...options.extraPayload,
  };

  return JSON.stringify(payload);
}

export interface AntigravityInputOptions {
  readonly toolName?: string | undefined;
  readonly toolArgs?: object | undefined;
  readonly subagentRole?: string | undefined;
  readonly conversationId?: string | undefined;
  readonly extraPayload?: object | undefined;
}

interface AntigravityPayload {
  conversationId: string;
  workspacePaths: readonly string[];
  toolCall: {
    name: string;
    args: object;
  };
  stepIdx: number;
  subagent?:
    | {
        name: string;
        role: string;
      }
    | undefined;
  agentType?: string | undefined;
}

export function buildAntigravityInput(options: AntigravityInputOptions = {}): string {
  const subagent =
    options.subagentRole === undefined
      ? undefined
      : { name: options.subagentRole, role: options.subagentRole };

  const payload: AntigravityPayload = {
    conversationId: options.conversationId ?? "conv-ag-456",
    workspacePaths: [process.cwd()],
    toolCall: {
      name: options.toolName ?? "write_to_file",
      args: options.toolArgs ?? {},
    },
    stepIdx: 1,
    subagent,
    agentType: options.subagentRole,
    ...options.extraPayload,
  };

  return JSON.stringify(payload);
}

export interface CodexInputOptions {
  readonly toolName?: string | undefined;
  readonly toolArgs?: object | undefined;
  readonly role?: string | undefined;
  readonly hookEventName?: string | undefined;
  readonly extraPayload?: object | undefined;
}

interface CodexPayload {
  hook_event_name: string;
  tool_name: string;
  tool: {
    name: string;
    args: object;
  };
  role?: string | undefined;
  agent_type?: string | undefined;
}

export function buildCodexInput(options: CodexInputOptions = {}): string {
  const toolName = options.toolName ?? "apply_diff";
  const payload: CodexPayload = {
    hook_event_name: options.hookEventName ?? "PreToolUse",
    tool_name: toolName,
    tool: {
      name: toolName,
      args: options.toolArgs ?? {},
    },
    role: options.role,
    agent_type: options.role,
    ...options.extraPayload,
  };

  return JSON.stringify(payload);
}

export interface MuseInputOptions {
  readonly toolName?: string | undefined;
  readonly toolArgs?: object | undefined;
  readonly agentType?: string | undefined;
  readonly agentId?: string | undefined;
  readonly sessionId?: string | undefined;
  readonly hookEventName?: string | undefined;
  readonly extraPayload?: object | undefined;
}

export function buildMuseInput(options: MuseInputOptions = {}): string {
  return JSON.stringify({
    hook_event_name: options.hookEventName ?? "PreToolUse",
    tool_name: options.toolName ?? "write_file",
    tool_input: options.toolArgs ?? {},
    session_id: options.sessionId ?? "muse-session-123",
    agent_type: options.agentType,
    agent_id: options.agentId,
    ...options.extraPayload,
  });
}
