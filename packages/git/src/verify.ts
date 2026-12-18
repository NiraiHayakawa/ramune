// 1 コマンド検証の実行と証跡生成（設計正本 §6.2 step 3）。
//
// 検証コマンドは必須引数であり、既定値への暗黙フォールバックは持たない（fail-fast）。
// 実行したコマンドを executedCommand として常に記録し、期待するコマンドと一致する
// 測定値だけから証跡（SuccessfulCheck / FailedCheck）を生成する。
import { createHash } from "node:crypto";

import {
  digestSchema,
  isoDateTimeSchema,
  nonZeroExitCodeSchema,
  sameVerificationCommand,
  verificationCommandSchema,
  type CommitId,
  type Digest,
  type FailedCheck,
  type IsoDateTime,
  type SuccessfulCheck,
  type VerificationCommand,
} from "@ramune/graph";

import { runProcess, type ProcessOutcome } from "./git-command.ts";
import { ProcessError } from "./process-error.ts";
import { VerificationProcessError } from "./verification-process-error.ts";
import { VerificationEvidenceError } from "./verification-evidence-error.ts";

export interface RunVerificationInput {
  /** 検証を実行する作業ディレクトリ（統合用 worktree のルート等）。 */
  readonly cwd: string;
  /** 検証対象のコミット（統合コミット）。証跡の checkedCommit になる。 */
  readonly checkedCommit: CommitId;
  /** 実行する検証コマンド。省略不可（既定値フォールバックなし）。 */
  readonly command: readonly string[];
}

/**
 * 検証コマンドの生の測定値。graph パッケージの証跡型とは意図的に分けてある:
 * 任意のコマンドの実行結果を正直に記録するのがこの型の責務であり、
 * 期待コマンドとの一致確認は toVerificationEvidence の責務である。
 */
export interface VerificationMeasurement {
  readonly executedCommand: VerificationCommand;
  readonly checkedCommit: CommitId;
  readonly exitCode: number;
  /** stdout バイト列の直後に stderr バイト列を連結した内容の SHA-256（16 進小文字）。 */
  readonly outputDigest: Digest;
  readonly finishedAt: IsoDateTime;
}

function digestOf(stdout: Buffer, stderr: Buffer): Digest {
  const digestHex = createHash("sha256")
    .update(Buffer.concat([stdout, stderr]))
    .digest("hex");
  return digestSchema.parse(digestHex);
}

function finishedAtNow(): IsoDateTime {
  return isoDateTimeSchema.parse(new Date().toISOString());
}

/** 検証を実行する。起動系の失敗は VerificationProcessError へ変換する。 */
async function executeVerification(
  command: readonly string[],
  cwd: string,
): Promise<ProcessOutcome> {
  try {
    return await runProcess(command, cwd);
  } catch (error) {
    if (error instanceof ProcessError) {
      throw new VerificationProcessError(command, String(error));
    }
    throw error;
  }
}

/** 終了コードとして記録できない終わり方（シグナル死亡等）を拒否する。 */
function assertRecordableExit(command: readonly string[], outcome: ProcessOutcome): number {
  if (outcome.terminatedBySignal || outcome.exitCode === null) {
    throw new VerificationProcessError(
      command,
      `プロセスがシグナル等で異常終了しました（exitCode=${String(outcome.exitCode)}）`,
    );
  }
  return outcome.exitCode;
}

/**
 * 検証コマンドを実行して測定する。非ゼロ終了は失敗ではなく「測定結果」である
 * （FailedCheck 証跡の材料になる）。証跡化できない終了（シグナルによる死亡・
 * 起動失敗・出力上限超過）のみ VerificationProcessError で拒否する。
 */
export async function runVerification(
  input: RunVerificationInput,
): Promise<VerificationMeasurement> {
  const { cwd, checkedCommit } = input;
  const command = verificationCommandSchema.parse(input.command);

  const outcome = await executeVerification(command, cwd);
  const exitCode = assertRecordableExit(command, outcome);

  return {
    executedCommand: command,
    checkedCommit,
    exitCode,
    outputDigest: digestOf(outcome.stdout, outcome.stderr),
    finishedAt: finishedAtNow(),
  };
}

/**
 * 測定値を graph パッケージの証跡（SuccessfulCheck | FailedCheck）に変換する。
 * 対象が期待コマンド（graph.verificationCommand）の実行結果でない場合は拒否する。
 */
export function toVerificationEvidence(
  measurement: VerificationMeasurement,
  expectedCommand: VerificationCommand,
): SuccessfulCheck | FailedCheck {
  if (!sameVerificationCommand(measurement.executedCommand, expectedCommand)) {
    throw new VerificationEvidenceError(measurement.executedCommand, expectedCommand);
  }

  if (measurement.exitCode === 0) {
    return {
      command: measurement.executedCommand,
      checkedCommit: measurement.checkedCommit,
      exitCode: 0,
      outputDigest: measurement.outputDigest,
      finishedAt: measurement.finishedAt,
    };
  }

  return {
    command: measurement.executedCommand,
    checkedCommit: measurement.checkedCommit,
    exitCode: nonZeroExitCodeSchema.parse(measurement.exitCode),
    outputDigest: measurement.outputDigest,
    finishedAt: measurement.finishedAt,
  };
}
