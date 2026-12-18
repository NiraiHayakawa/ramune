// GraphStore の公開契約（設計正本 §4）: initialize / read による初期化と読み戻し、
// および version !== 2 の拒否（v1 は transaction 前に raw のまま残す）。
//
// transaction（mutex 直列化・expected_revision 検査・atomic replace の失敗注入）は
// store-transaction.test.ts、v1 の退避は store-persistence.test.ts へ分割した。
import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  GraphStore,
  GraphFileCorruptedError,
  GraphNotInitializedError,
  UnsupportedGraphVersionError,
  VerificationCommandConfigMismatchError,
} from "../src/store.ts";
import {
  loadRamuneConfig,
  RAMUNE_CONFIG_RELATIVE_PATH,
  RamuneConfigCorruptedError,
  RamuneConfigNotFoundError,
} from "../src/index.ts";
import { createGraph, verificationCommandSchema, type GraphV2 } from "@ramune/graph";
import {
  captureRejection,
  makeRepositoryRoot,
  readPersistedText,
  writeRawGraph,
  LEGACY_V1_RAW,
} from "./store-support.ts";

const TEST_VERIFY_CMD = verificationCommandSchema.parse(["pnpm", "check"]);

describe("GraphStore.initialize / read", () => {
  let repositoryRoot: string;

  beforeEach(() => {
    repositoryRoot = makeRepositoryRoot();
  });

  afterEach(() => {
    fs.rmSync(repositoryRoot, { recursive: true, force: true });
  });

  it("ファイルが無ければ goal で初期グラフを作って永続化する", async () => {
    expect.hasAssertions();
    const store = new GraphStore({ repositoryRoot, verificationCommand: TEST_VERIFY_CMD });

    const graph = await store.initialize("テスト用ゴール");

    expect(graph).toStrictEqual(
      createGraph({ goal: "テスト用ゴール", verificationCommand: TEST_VERIFY_CMD }),
    );
    // SAFETY: 直前で store.initialize が書いた永続化フォーマットそのものを読み戻して
    // いるため、GraphV2 の形であることは書き込み側（store.ts）の契約から保証される。
    // この後の toStrictEqual(graph) がその形の食い違いを検出する。
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- 上記 SAFETY のとおり
    const persisted = JSON.parse(readPersistedText(repositoryRoot)) as GraphV2;
    expect(persisted).toStrictEqual(graph);
  });

  it("initialize の戻り値を read() で同値に読み戻せる", async () => {
    expect.hasAssertions();
    const store = new GraphStore({ repositoryRoot, verificationCommand: TEST_VERIFY_CMD });
    const created = await store.initialize("テスト用ゴール");

    const loaded = await store.read();

    expect(loaded).toStrictEqual(created);
  });
});

describe("GraphStore: 永続化フォーマット", () => {
  let repositoryRoot: string;

  beforeEach(() => {
    repositoryRoot = makeRepositoryRoot();
  });

  afterEach(() => {
    fs.rmSync(repositoryRoot, { recursive: true, force: true });
  });

  it("永続化フォーマットは整形済み JSON + 末尾改行であり、一時ファイルを残さない", async () => {
    expect.hasAssertions();
    const store = new GraphStore({ repositoryRoot, verificationCommand: TEST_VERIFY_CMD });
    await store.initialize("テスト用ゴール");

    const text = readPersistedText(repositoryRoot);
    expect(text.endsWith("\n")).toBe(true);
    expect(text.startsWith('{\n  "version": 2')).toBe(true);

    const directoryEntries = fs.readdirSync(path.join(repositoryRoot, ".ramune"));
    expect(directoryEntries).toStrictEqual(["graph.json"]);
  });

  it("既にファイルがある場合、initialize の goal は無視され既存内容が返る", async () => {
    expect.hasAssertions();
    const store = new GraphStore({ repositoryRoot, verificationCommand: TEST_VERIFY_CMD });
    const first = await store.initialize("最初のゴール");

    const second = await store.initialize("無視されるべきゴール");

    expect(second).toStrictEqual(first);
  });
});

describe("GraphStore.read: 未初期化", () => {
  let repositoryRoot: string;

  beforeEach(() => {
    repositoryRoot = makeRepositoryRoot();
  });

  afterEach(() => {
    fs.rmSync(repositoryRoot, { recursive: true, force: true });
  });

  it("ファイルも無く initialize もしていない状態での read() は GraphNotInitializedError", async () => {
    expect.hasAssertions();
    const store = new GraphStore({ repositoryRoot, verificationCommand: TEST_VERIFY_CMD });

    await expect(store.read()).rejects.toThrow(GraphNotInitializedError);
  });
});

describe("GraphStore: version ゲート（§4）", () => {
  let repositoryRoot: string;

  beforeEach(() => {
    repositoryRoot = makeRepositoryRoot();
  });

  afterEach(() => {
    fs.rmSync(repositoryRoot, { recursive: true, force: true });
  });

  it("version 1 のファイルに対する read() は UnsupportedGraphVersionError（Corrupted ではない）", async () => {
    expect.hasAssertions();
    writeRawGraph(repositoryRoot, LEGACY_V1_RAW);
    const store = new GraphStore({ repositoryRoot, verificationCommand: TEST_VERIFY_CMD });

    const capturedError = await captureRejection(store.read());

    expect(capturedError).toBeInstanceOf(UnsupportedGraphVersionError);
    if (!(capturedError instanceof UnsupportedGraphVersionError)) {
      throw new Error("UnsupportedGraphVersionError になるべき");
    }
    expect(capturedError.actualVersion).toBe(1);
  });

  it("version 1 のファイルに対する transaction は、mutate を実行せず拒否する", async () => {
    expect.hasAssertions();
    writeRawGraph(repositoryRoot, LEGACY_V1_RAW);
    const store = new GraphStore({ repositoryRoot, verificationCommand: TEST_VERIFY_CMD });
    let mutateCalled = false;

    await expect(
      store.transaction({}, (graph) => {
        mutateCalled = true;
        return graph;
      }),
    ).rejects.toThrow(UnsupportedGraphVersionError);

    expect(mutateCalled).toBe(false);
    // 変更操作よりも先に拒否されているため、raw ファイルはそのまま残る
    expect(readPersistedText(repositoryRoot)).toBe(LEGACY_V1_RAW);
  });
});

describe("GraphStore.read: 壊れたファイル", () => {
  let repositoryRoot: string;

  beforeEach(() => {
    repositoryRoot = makeRepositoryRoot();
  });

  afterEach(() => {
    fs.rmSync(repositoryRoot, { recursive: true, force: true });
  });

  it("version フィールドが無い JSON オブジェクトは GraphFileCorruptedError", async () => {
    expect.hasAssertions();
    writeRawGraph(
      repositoryRoot,
      JSON.stringify({
        goal: "g",
        revision: 0,
        nextAllocationId: 1,
        session: { state: "inactive" },
        nodes: [],
      }),
    );
    const store = new GraphStore({ repositoryRoot, verificationCommand: TEST_VERIFY_CMD });

    await expect(store.read()).rejects.toThrow(GraphFileCorruptedError);
  });

  it("JSON として壊れているファイルは SyntaxError のまま伝播する", async () => {
    expect.hasAssertions();
    writeRawGraph(repositoryRoot, "{ not valid json");
    const store = new GraphStore({ repositoryRoot, verificationCommand: TEST_VERIFY_CMD });

    await expect(store.read()).rejects.toThrow(SyntaxError);
  });

  it("設定された verificationCommand と永続化済みグラフの値が食い違う場合は VerificationCommandConfigMismatchError", async () => {
    expect.hasAssertions();
    const firstStore = new GraphStore({ repositoryRoot, verificationCommand: TEST_VERIFY_CMD });
    await firstStore.initialize("テスト用ゴール");

    const otherCommand = verificationCommandSchema.parse(["cargo", "test"]);
    const secondStore = new GraphStore({ repositoryRoot, verificationCommand: otherCommand });

    await expect(secondStore.read()).rejects.toThrow(VerificationCommandConfigMismatchError);
  });
});

describe(loadRamuneConfig, () => {
  let repositoryRoot: string;

  beforeEach(() => {
    repositoryRoot = makeRepositoryRoot();
  });

  afterEach(() => {
    fs.rmSync(repositoryRoot, { recursive: true, force: true });
  });

  it("ramune.config.json が無ければ RamuneConfigNotFoundError で fail-fast する", async () => {
    expect.hasAssertions();
    await expect(loadRamuneConfig(repositoryRoot)).rejects.toThrow(RamuneConfigNotFoundError);
  });

  it("verificationCommand が空配列や不正形なら RamuneConfigCorruptedError で拒否する", async () => {
    expect.hasAssertions();
    fs.writeFileSync(
      path.join(repositoryRoot, RAMUNE_CONFIG_RELATIVE_PATH),
      JSON.stringify({ verificationCommand: [] }),
    );
    await expect(loadRamuneConfig(repositoryRoot)).rejects.toThrow(RamuneConfigCorruptedError);
  });

  it("有効な ramune.config.json を型付きで読み込む", async () => {
    expect.hasAssertions();
    fs.writeFileSync(
      path.join(repositoryRoot, RAMUNE_CONFIG_RELATIVE_PATH),
      JSON.stringify({ verificationCommand: ["npm", "test"] }),
    );
    const config = await loadRamuneConfig(repositoryRoot);
    expect(config.verificationCommand).toStrictEqual(["npm", "test"]);
  });
});
