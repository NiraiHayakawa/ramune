import { StdioServerTransport } from "@modelcontextprotocol/server/stdio";
import { createRamuneForwardingServer, type CallToolForwarder } from "./server.ts";

export interface RunningRamuneStdioProxy {
  readonly close: () => Promise<void>;
}

/**
 * stdio で MCP 要求を受け取り、入力スキーマ検証後の tools/call を
 * forwardCallTool へ委譲する薄いプロキシを起動する。
 */
export async function startRamuneStdioProxy(
  forwardCallTool: CallToolForwarder,
): Promise<RunningRamuneStdioProxy> {
  const server = createRamuneForwardingServer(forwardCallTool);
  const transport = new StdioServerTransport();
  await server.connect(transport);
  return {
    close: async () => {
      await server.close();
    },
  };
}
