// oxlint-disable-next-line import/no-nodejs-modules -- CLI entrypoint router
import process from "node:process";

const VERSION = "0.1.0";
const ARG_OFFSET = 2;

const USAGE_TEXT = [
  "Usage: ramune <command> [options]",
  "",
  "Commands:",
  "  mcp [--cwd <dir>]                                         Run the stdio MCP proxy with auto-started HTTP daemon",
  "  serve (--port <1-65535> | --ephemeral-port) [--cwd <dir>] Start the shared HTTP MCP server",
  "  status [--cwd <dir>]                                      Print read-only graph status",
  "  viewer --port <1-65535> [--cwd <dir>]                     Serve the read-only graph viewer",
  "  hook <claude|antigravity|codex|muse>                      Run the PreToolUse policy hook",
  '  init (--verify "<cmd>" | --verify-arg <arg>...) [--cwd <dir>]',
  "                                                            Initialize ramune files in a git repo",
  "",
  "Options:",
  "  -h, --help                                                Show help",
  "  -v, --version                                             Show version",
].join("\n");

const APP_SUBCOMMANDS = new Set(["mcp", "serve", "status", "viewer", "init"]);

function handleTopLevelOption(subcommand: string): boolean {
  if (subcommand === "--help" || subcommand === "-h") {
    process.stdout.write(`${USAGE_TEXT}\n`);
    return true;
  }
  if (subcommand === "--version" || subcommand === "-v") {
    process.stdout.write(`${VERSION}\n`);
    return true;
  }
  return false;
}

async function dispatchSubcommand(subcommand: string, rest: readonly string[]): Promise<void> {
  if (subcommand === "hook") {
    const mod = await import("./hook.ts");
    await mod.runHookCommand(rest);
    return;
  }
  if (APP_SUBCOMMANDS.has(subcommand)) {
    const mod = await import("./app.ts");
    await mod.runAppCommand(subcommand, rest);
    return;
  }
  process.stderr.write(`Unknown command "${subcommand}".\n\n${USAGE_TEXT}\n`);
  process.exitCode = 1;
}

async function main(): Promise<void> {
  const [subcommand, ...rest] = process.argv.slice(ARG_OFFSET);
  if (subcommand === undefined) {
    process.stderr.write(`${USAGE_TEXT}\n`);
    process.exitCode = 1;
    return;
  }
  if (handleTopLevelOption(subcommand)) {
    return;
  }
  await dispatchSubcommand(subcommand, rest);
}

try {
  await main();
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
}
