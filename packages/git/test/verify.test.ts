import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { verificationCommandSchema, type FailedCheck, type SuccessfulCheck } from "@ramune/graph";
import {
  VerificationEvidenceError,
  VerificationProcessError,
  runVerification,
  toVerificationEvidence,
} from "../src/index.ts";
import type { VerificationMeasurement } from "../src/index.ts";
import { parseCommitId } from "./support/journal-fixture.ts";
import { createGitRepo, installStubBinary, revParseHead } from "./support/fake-git-repo.ts";

// oxlint-disable-next-line eslint/no-magic-numbers -- 検証が「失敗」することまでを見るための任意の非ゼロ値。
const FAILURE_EXIT_CODE = 3;
const EXPECTED_COMMAND = verificationCommandSchema.parse(["custom-check", "--strict"]);
const OTHER_COMMAND = verificationCommandSchema.parse(["echo", "lightweight"]);

interface StubEvidence {
  readonly measurement: VerificationMeasurement;
  readonly evidence: SuccessfulCheck | FailedCheck;
}

async function evidenceFromStubCommand(
  binDir: string,
  cwd: string,
  scriptBody: string,
): Promise<StubEvidence> {
  installStubBinary(binDir, "custom-check", scriptBody);
  const originalPath = process.env["PATH"];
  process.env["PATH"] = `${binDir}:${originalPath ?? ""}`;
  try {
    const measurement = await runVerification({
      cwd,
      checkedCommit: parseCommitId(revParseHead(cwd)),
      command: EXPECTED_COMMAND,
    });
    return { measurement, evidence: toVerificationEvidence(measurement, EXPECTED_COMMAND) };
  } finally {
    process.env["PATH"] = originalPath;
  }
}

describe(runVerification, () => {
  let parentDir: string;
  let cwd: string;

  beforeEach(async () => {
    parentDir = fs.mkdtempSync(path.join(os.tmpdir(), "ramune-git-verify-test-"));
    cwd = await createGitRepo(parentDir);
  });

  afterEach(() => {
    fs.rmSync(parentDir, { recursive: true, force: true });
  });

  it("成功した検証は exitCode 0 と出力ダイジェストを記録する", async () => {
    expect.hasAssertions();
    const measurement = await runVerification({
      cwd,
      checkedCommit: parseCommitId(revParseHead(cwd)),
      command: ["echo", "check-output"],
    });
    expect(measurement.exitCode).toBe(0);
    expect(measurement.executedCommand).toStrictEqual(["echo", "check-output"]);
    const expectedDigest = crypto.createHash("sha256").update("check-output\n").digest("hex");
    expect(measurement.outputDigest).toBe(expectedDigest);
  });

  it("失敗した検証は非ゼロの exitCode をそのまま記録する", async () => {
    expect.hasAssertions();
    const measurement = await runVerification({
      cwd,
      checkedCommit: parseCommitId(revParseHead(cwd)),
      command: ["node", "-e", `process.exit(${FAILURE_EXIT_CODE})`],
    });
    expect(measurement.exitCode).toBe(FAILURE_EXIT_CODE);
  });

  it("シグナルで終了した検証プロセスは証跡にできず型付きエラーになる", async () => {
    expect.hasAssertions();
    await expect(
      runVerification({
        cwd,
        checkedCommit: parseCommitId(revParseHead(cwd)),
        command: ["/bin/sh", "-c", "kill -TERM $$"],
      }),
    ).rejects.toThrow(VerificationProcessError);
  });
});

describe(toVerificationEvidence, () => {
  let parentDir: string;
  let cwd: string;

  beforeEach(async () => {
    parentDir = fs.mkdtempSync(path.join(os.tmpdir(), "ramune-git-verify-test-"));
    cwd = await createGitRepo(parentDir);
  });

  afterEach(() => {
    fs.rmSync(parentDir, { recursive: true, force: true });
  });

  it("期待コマンドの成功結果を SuccessfulCheck 証跡にできる", async () => {
    expect.hasAssertions();
    const binDir = path.join(parentDir, "bin");
    const { measurement, evidence } = await evidenceFromStubCommand(
      binDir,
      cwd,
      'printf "stub check ok"\nexit 0',
    );
    if (evidence.exitCode !== 0) {
      throw new Error("成功スタブなのに FailedCheck になった");
    }
    const expectedDigest = crypto.createHash("sha256").update("stub check ok").digest("hex");
    expect(evidence).toStrictEqual({
      command: EXPECTED_COMMAND,
      checkedCommit: evidence.checkedCommit,
      exitCode: 0,
      outputDigest: expectedDigest,
      finishedAt: measurement.finishedAt,
    });
  });
});

describe("toVerificationEvidence: 失敗測定", () => {
  let parentDir: string;
  let cwd: string;

  beforeEach(async () => {
    parentDir = fs.mkdtempSync(path.join(os.tmpdir(), "ramune-git-verify-fail-"));
    cwd = await createGitRepo(parentDir);
  });

  afterEach(() => {
    fs.rmSync(parentDir, { recursive: true, force: true });
  });

  it("期待コマンドの非ゼロ終了は FailedCheck 証跡になる", async () => {
    expect.hasAssertions();
    const binDir = path.join(parentDir, "bin");
    const { evidence } = await evidenceFromStubCommand(
      binDir,
      cwd,
      'echo "check failed" >&2\nexit 2',
    );
    if (evidence.exitCode === 0) {
      throw new Error("失敗スタブなのに SuccessfulCheck になった");
    }
    expect(evidence.command).toStrictEqual(EXPECTED_COMMAND);
    expect(evidence.outputDigest).toBe(
      crypto.createHash("sha256").update("check failed\n").digest("hex"),
    );
  });
});

describe("toVerificationEvidence: 不一致拒否", () => {
  let parentDir: string;
  let cwd: string;

  beforeEach(async () => {
    parentDir = fs.mkdtempSync(path.join(os.tmpdir(), "ramune-git-verify-mismatch-"));
    cwd = await createGitRepo(parentDir);
  });

  afterEach(() => {
    fs.rmSync(parentDir, { recursive: true, force: true });
  });

  it("期待コマンド以外の実行結果は証跡にできない（証跡の command が嘘をつかない）", async () => {
    expect.hasAssertions();
    const measurement = await runVerification({
      cwd,
      checkedCommit: parseCommitId(revParseHead(cwd)),
      command: OTHER_COMMAND,
    });
    expect(() => toVerificationEvidence(measurement, EXPECTED_COMMAND)).toThrow(
      VerificationEvidenceError,
    );
  });
});
