import type { VerificationCommand } from "@ramune/graph";

export class VerificationCommandConfigMismatchError extends Error {
  readonly filePath: string;
  readonly configuredCommand: VerificationCommand;
  readonly persistedCommand: VerificationCommand;

  constructor(
    filePath: string,
    configuredCommand: VerificationCommand,
    persistedCommand: VerificationCommand,
  ) {
    super(
      `${filePath} の verificationCommand（${persistedCommand.join(" ")}）が ramune.config.json の設定（${configuredCommand.join(" ")}）と一致しません。`,
    );
    this.name = "VerificationCommandConfigMismatchError";
    this.filePath = filePath;
    this.configuredCommand = configuredCommand;
    this.persistedCommand = persistedCommand;
  }
}
