import { verificationCommandSchema, type VerificationCommand } from "@ramune/graph";

const MAX_PORT_NUMBER = 65_535;
const DECIMAL_BASE = 10;

class CliArgumentError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CliArgumentError";
  }
}

export interface PortAndCwdArgs {
  readonly port: number;
  readonly cwd: string | undefined;
}

export interface CwdOnlyArgs {
  readonly cwd: string | undefined;
}

export interface InitArgs {
  readonly verificationCommand: VerificationCommand;
  readonly port: number;
  readonly cwd: string | undefined;
}

interface MutableFlagState {
  port: number | undefined;
  cwd: string | undefined;
  verifyString: string | undefined;
  readonly verifyArgs: string[];
}

type FlagHandler = (state: MutableFlagState, value: string) => void;

function readNextValue(args: readonly string[], index: number, flag: string): string {
  const value = args[index + 1];
  if (value === undefined || value.length === 0) {
    throw new CliArgumentError(`${flag} requires a non-empty value.`);
  }
  return value;
}

function parsePortValue(raw: string): number {
  if (!/^\d+$/u.test(raw)) {
    throw new CliArgumentError(`Invalid --port "${raw}". Expected an integer between 1 and 65535.`);
  }
  const parsed = Number.parseInt(raw, DECIMAL_BASE);
  if (!Number.isSafeInteger(parsed) || parsed <= 0 || parsed > MAX_PORT_NUMBER) {
    throw new CliArgumentError(`Invalid --port "${raw}". Expected an integer between 1 and 65535.`);
  }
  return parsed;
}

const COMMON_HANDLERS: ReadonlyMap<string, FlagHandler> = new Map([
  [
    "--port",
    (state, value) => {
      state.port = parsePortValue(value);
    },
  ],
  [
    "--cwd",
    (state, value) => {
      state.cwd = value;
    },
  ],
]);

const INIT_HANDLERS: ReadonlyMap<string, FlagHandler> = new Map([
  ...COMMON_HANDLERS,
  [
    "--verify",
    (state, value) => {
      state.verifyString = value;
    },
  ],
  [
    "--verify-arg",
    (state, value) => {
      state.verifyArgs.push(value);
    },
  ],
]);

function collectFlags(
  args: readonly string[],
  handlers: ReadonlyMap<string, FlagHandler>,
): MutableFlagState {
  const state: MutableFlagState = {
    port: undefined,
    cwd: undefined,
    verifyString: undefined,
    verifyArgs: [],
  };
  for (let index = 0; index < args.length; index += 2) {
    const token = args[index];
    const handler = token === undefined ? undefined : handlers.get(token);
    if (token === undefined || handler === undefined) {
      throw new CliArgumentError(`Unknown argument "${String(token)}".`);
    }
    handler(state, readNextValue(args, index, token));
  }
  return state;
}

export function parsePortAndCwdArgs(args: readonly string[]): PortAndCwdArgs {
  const state = collectFlags(args, COMMON_HANDLERS);
  if (state.port === undefined) {
    throw new CliArgumentError("Missing required flag --port <1-65535>.");
  }
  return { port: state.port, cwd: state.cwd };
}

export function parseCwdOnlyArgs(args: readonly string[]): CwdOnlyArgs {
  const cwdOnly = new Map<string, FlagHandler>([
    [
      "--cwd",
      (state, value) => {
        state.cwd = value;
      },
    ],
  ]);
  return { cwd: collectFlags(args, cwdOnly).cwd };
}

function resolveVerifyCommand(
  verifyString: string | undefined,
  verifyArgs: readonly string[],
): VerificationCommand {
  if (verifyString !== undefined && verifyArgs.length > 0) {
    throw new CliArgumentError("Specify either --verify or --verify-arg, not both.");
  }
  if (verifyString === undefined && verifyArgs.length === 0) {
    throw new CliArgumentError('Missing required flag --verify "<cmd>" or --verify-arg <arg>.');
  }
  const tokens =
    verifyString === undefined
      ? [...verifyArgs]
      : verifyString
          .trim()
          .split(/\s+/u)
          .filter((part) => part.length > 0);
  const parsed = verificationCommandSchema.safeParse(tokens);
  if (!parsed.success) {
    throw new CliArgumentError("Verification command must contain at least one non-empty token.");
  }
  return parsed.data;
}

export function parseInitArgs(args: readonly string[]): InitArgs {
  const state = collectFlags(args, INIT_HANDLERS);
  if (state.port === undefined) {
    throw new CliArgumentError("Missing required flag --port <1-65535>.");
  }
  return {
    verificationCommand: resolveVerifyCommand(state.verifyString, state.verifyArgs),
    port: state.port,
    cwd: state.cwd,
  };
}
