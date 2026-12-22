import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import type { CallToolResult } from "@modelcontextprotocol/server";
import { verificationCommandSchema } from "@ramune/graph";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  createRamuneForwardingServer,
  createRamuneServer,
  type CallToolArguments,
} from "../src/server.ts";
import { GraphStore } from "../src/store.ts";

const TEST_VERIFY_CMD = verificationCommandSchema.parse(["pnpm", "check"]);

interface ForwardedCall {
  readonly toolName: string;
  readonly rawArguments: CallToolArguments;
}

async function connectForwardingClient(
  handler: (toolName: string, rawArguments: CallToolArguments) => Promise<CallToolResult>,
) {
  const server = createRamuneForwardingServer(handler);
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "ramune-forwarding-test", version: "0.0.0" });
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  return {
    client,
    close: async () => {
      await client.close();
      await server.close();
    },
  };
}

async function listDirectTools() {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "ramune-forward-list-"));
  const server = createRamuneServer({
    store: new GraphStore({ repositoryRoot: tempDir, verificationCommand: TEST_VERIFY_CMD }),
  });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "ramune-direct-test", version: "0.0.0" });
  try {
    await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
    return await client.listTools();
  } finally {
    await Promise.all([client.close(), server.close()]);
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

describe("ramune forwarding MCP server: schema and listing", () => {
  it("exposes the exact same 13 tool definitions as createRamuneServer", async () => {
    expect.hasAssertions();
    const forwarding = await connectForwardingClient(async () => ({
      content: [{ type: "text", text: "unused" }],
    }));
    try {
      const [directTools, forwardedTools] = await Promise.all([
        listDirectTools(),
        forwarding.client.listTools(),
      ]);
      expect(forwardedTools.tools).toStrictEqual(directTools.tools);
    } finally {
      await forwarding.close();
    }
  });

  it("rejects schema-invalid arguments without calling forwardCallTool", async () => {
    expect.hasAssertions();
    const calls: ForwardedCall[] = [];
    const forwarding = await connectForwardingClient(async (toolName, rawArguments) => {
      calls.push({ toolName, rawArguments });
      return { content: [{ type: "text", text: "should-not-run" }] };
    });
    try {
      await expect(
        forwarding.client.callTool({ name: "ramune_start", arguments: {} }),
      ).rejects.toThrow(/JSON Schema/u);
      expect(calls).toStrictEqual([]);
    } finally {
      await forwarding.close();
    }
  });
});

describe("ramune forwarding MCP server: routing", () => {
  it("rejects unknown tool names without calling forwardCallTool", async () => {
    expect.hasAssertions();
    const calls: ForwardedCall[] = [];
    const forwarding = await connectForwardingClient(async (toolName, rawArguments) => {
      calls.push({ toolName, rawArguments });
      return { content: [{ type: "text", text: "should-not-run" }] };
    });
    try {
      await expect(
        forwarding.client.callTool({ name: "ramune_nonexistent", arguments: {} }),
      ).rejects.toThrow(/未知のツール/u);
      expect(calls).toStrictEqual([]);
    } finally {
      await forwarding.close();
    }
  });

  it("forwards valid tool calls and preserves isError and content", async () => {
    expect.hasAssertions();
    const calls: ForwardedCall[] = [];
    const forwarding = await connectForwardingClient(async (toolName, rawArguments) => {
      calls.push({ toolName, rawArguments });
      return { isError: true, content: [{ type: "text", text: `forwarded:${toolName}` }] };
    });
    try {
      const result = await forwarding.client.callTool({
        name: "ramune_start",
        arguments: { goal: "proxy-test" },
      });
      expect(calls).toStrictEqual([
        { toolName: "ramune_start", rawArguments: { goal: "proxy-test" } },
      ]);
      expect(result).toStrictEqual({
        isError: true,
        content: [{ type: "text", text: "forwarded:ramune_start" }],
      });
    } finally {
      await forwarding.close();
    }
  });
});
