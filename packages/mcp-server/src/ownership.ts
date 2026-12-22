// graph 配置パス（canonical リポジトリルート）の所有検査と主張（設計正本 §5）。
//
// サーバーは起動時に次の2点を検査し、不一致は fail-closed で拒否する:
//   1. repositoryRoot が git リポジトリルートであること（.git が存在する）
//   2. 同じ .ramune/ 配置パスを、別の生きているサーバープロセスが既に所有して
//      いないこと
//
// 「所有」の記録は `.ramune/server-owner.json`（pid・リポジトリルート・起動時刻）。
// マーカーの pid が死んでいる場合は前プロセスの残骸であり、引き継いで書き直す
// （crash 後の再起動を妨げない。生きている所有者との競合だけが拒否対象）。
// port bind 排他（ADR 0013）が二重起動の第一線であり、このマーカーは「別ディレクトリ
// から同じ .ramune/ を指して起動した」ケースの第二線として働く。
// oxlint-disable-next-line import/no-nodejs-modules -- main.ts のコメント参照。
import fs from "node:fs/promises";
// oxlint-disable-next-line import/no-nodejs-modules -- main.ts のコメント参照。
import path from "node:path";
// oxlint-disable-next-line import/no-nodejs-modules -- main.ts のコメント参照。
import process from "node:process";
import { z } from "zod";
import { GraphPathOwnershipError } from "./graph-path-ownership-error.ts";
import { isErrnoException } from "./is-errno-exception.ts";

const OWNER_RELATIVE_PATH = ".ramune/server-owner.json";

const ownerMarkerSchema = z.object({
  pid: z.number(),
  port: z.number(),
  repositoryRoot: z.string(),
  startedAt: z.string(),
});

export type OwnerMarker = z.infer<typeof ownerMarkerSchema>;

/** プロセスが生存しているか（kill(pid, 0) のシグナル無送信確認）。 */
function isProcessAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    // ESRCH = 該当プロセスが存在しない。EPERM は生存しているが権限がない意味であり、
    // 生存扱いにする（fail-closed）。ErrnoException と判定できない例外は
    // 「生存しているかどうか確定できない」ため、fail-closed で生存扱いにする。
    return !isErrnoException(error) || error.code !== "ESRCH";
  }
}

async function pathExists(target: string): Promise<boolean> {
  try {
    await fs.access(target);
    return true;
  } catch {
    return false;
  }
}

async function readOwnerMarker(ownerFilePath: string): Promise<OwnerMarker | undefined> {
  try {
    const parsed: unknown = JSON.parse(await fs.readFile(ownerFilePath, "utf-8"));
    return ownerMarkerSchema.parse(parsed);
  } catch {
    return undefined;
  }
}

function ownerMarkerPath(repositoryRoot: string): string {
  return path.join(repositoryRoot, OWNER_RELATIVE_PATH);
}

function liveOwnerOrUndefined(existing: OwnerMarker | undefined): OwnerMarker | undefined {
  if (
    existing === undefined ||
    !Number.isSafeInteger(existing.pid) ||
    !isProcessAlive(existing.pid)
  ) {
    return undefined;
  }
  return existing;
}

function throwAlreadyOwned(repositoryRoot: string, existing: OwnerMarker): never {
  // 生存マーカーは「別のサーバープロセスが所有中」を意味する。同一 pid の
  // 再入も許さない（fail-closed。正常な再起動では旧プロセスは死んでいるため
  // マーカーの pid も死んでいて、この分岐には到達しない）
  throw new GraphPathOwnershipError(
    repositoryRoot,
    `別のサーバープロセス（pid=${String(existing.pid)}）が既にこの配置パスを所有している。` +
      "複数セッションは同一サーバーへ HTTP 接続すること（ADR 0013）",
  );
}

function rejectIfOwnedByLiveProcess(
  repositoryRoot: string,
  existing: OwnerMarker | undefined,
): void {
  const live = liveOwnerOrUndefined(existing);
  if (live !== undefined) {
    throwAlreadyOwned(repositoryRoot, live);
  }
}

async function writeOwnerMarkerExclusive(
  ownerFilePath: string,
  repositoryRoot: string,
  port: number,
): Promise<void> {
  const marker: OwnerMarker = {
    pid: process.pid,
    port,
    repositoryRoot,
    startedAt: new Date().toISOString(),
  };
  await fs.mkdir(path.dirname(ownerFilePath), { recursive: true });
  await fs.writeFile(ownerFilePath, `${JSON.stringify(marker, null, 2)}\n`, {
    encoding: "utf-8",
    flag: "wx",
  });
}

async function unlinkIfPresent(filePath: string): Promise<void> {
  try {
    await fs.unlink(filePath);
  } catch (error) {
    if (!isErrnoException(error) || error.code !== "ENOENT") {
      throw error;
    }
  }
}

async function reclaimStaleOwnerMarker(
  ownerFilePath: string,
  repositoryRoot: string,
  port: number,
): Promise<void> {
  const existing = await readOwnerMarker(ownerFilePath);
  rejectIfOwnedByLiveProcess(repositoryRoot, existing);
  await unlinkIfPresent(ownerFilePath);
  try {
    await writeOwnerMarkerExclusive(ownerFilePath, repositoryRoot, port);
  } catch (error) {
    if (isErrnoException(error) && error.code === "EEXIST") {
      throw new GraphPathOwnershipError(
        repositoryRoot,
        "所有マーカーの取得競合が発生した。複数セッションは同一サーバーへ HTTP 接続すること（ADR 0013）",
      );
    }
    throw error;
  }
}

async function claimOwnerMarker(
  ownerFilePath: string,
  repositoryRoot: string,
  port: number,
): Promise<void> {
  try {
    await writeOwnerMarkerExclusive(ownerFilePath, repositoryRoot, port);
    return;
  } catch (error) {
    if (!isErrnoException(error) || error.code !== "EEXIST") {
      throw error;
    }
  }
  await reclaimStaleOwnerMarker(ownerFilePath, repositoryRoot, port);
}

export async function assertGitRepositoryRoot(repositoryRoot: string): Promise<void> {
  if (!(await pathExists(path.join(repositoryRoot, ".git")))) {
    throw new GraphPathOwnershipError(
      repositoryRoot,
      "git リポジトリルートではない（.git が無い）。ramune MCP サーバーは canonical リポジトリルートから起動する必要がある",
    );
  }
}

/** 生存中のサーバー所有マーカーを返す。不在・破損・死亡 pid の場合は undefined。 */
export async function readLiveGraphOwner(repositoryRoot: string): Promise<OwnerMarker | undefined> {
  const existing = await readOwnerMarker(ownerMarkerPath(repositoryRoot));
  return liveOwnerOrUndefined(existing);
}

export async function acquireGraphPathOwnership(
  repositoryRoot: string,
  port: number,
): Promise<void> {
  await assertGitRepositoryRoot(repositoryRoot);
  await claimOwnerMarker(ownerMarkerPath(repositoryRoot), repositoryRoot, port);
}

/** 終了時に所有マーカーを取り除く。既に無い場合（crash 後の後片付け等）は無視。 */
export async function releaseGraphPathOwnership(repositoryRoot: string): Promise<void> {
  try {
    await fs.unlink(ownerMarkerPath(repositoryRoot));
  } catch {
    // 既にマーカーが無い場合（crash 後の後片付け等）は無視してよい。
  }
}
