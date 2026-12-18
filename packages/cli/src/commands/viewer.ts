// oxlint-disable-next-line import/no-nodejs-modules -- CLI viewer HTTP server
import fs from "node:fs/promises";
// oxlint-disable-next-line import/no-nodejs-modules -- CLI viewer HTTP server
import http, { type IncomingMessage, type ServerResponse } from "node:http";
// oxlint-disable-next-line import/no-nodejs-modules -- CLI viewer HTTP server
import path from "node:path";
// oxlint-disable-next-line import/no-nodejs-modules -- CLI viewer HTTP server
import process from "node:process";
import { z } from "zod";
import { GRAPH_FILE_RELATIVE_PATH } from "@ramune/graph";
import { resolveCanonicalRepositoryRoot } from "@ramune/hooks/core";
import { parsePortAndCwdArgs } from "../args.ts";

const HTTP_OK = 200;
const HTTP_NOT_FOUND = 404;
const HTTP_METHOD_NOT_ALLOWED = 405;
const HTTP_INTERNAL_ERROR = 500;

const enoentSchema = z.looseObject({ code: z.literal("ENOENT") });

const CONTENT_TYPES: ReadonlyMap<string, string> = new Map([
  [".html", "text/html; charset=utf-8"],
  [".js", "application/javascript; charset=utf-8"],
  [".mjs", "application/javascript; charset=utf-8"],
  [".css", "text/css; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".svg", "image/svg+xml"],
]);

interface ViewerContext {
  readonly assetDir: string;
  readonly graphFilePath: string;
}

interface HttpPayload {
  readonly statusCode: number;
  readonly contentType: string;
  readonly body: string | Buffer;
}

function contentTypeFor(filePath: string): string {
  return CONTENT_TYPES.get(path.extname(filePath)) ?? "application/octet-stream";
}

function resolveViewerAssetDir(): string {
  return path.resolve(import.meta.dirname, "viewer");
}

function resolveStaticPath(assetDir: string, urlPath: string): string | undefined {
  const normalizedPath = urlPath === "/" ? "index.html" : urlPath.replace(/^\/+/u, "");
  const resolved = path.resolve(assetDir, normalizedPath);
  const boundary = `${assetDir}${path.sep}`;
  if (resolved !== assetDir && !resolved.startsWith(boundary)) {
    return undefined;
  }
  return resolved;
}

async function readIfFound(filePath: string): Promise<Buffer | undefined> {
  try {
    return await fs.readFile(filePath);
  } catch (error) {
    if (error instanceof Error && enoentSchema.safeParse(error).success) {
      return undefined;
    }
    throw error;
  }
}

function sendResponse(res: ServerResponse, payload: HttpPayload): void {
  res.writeHead(payload.statusCode, { "Content-Type": payload.contentType });
  res.end(payload.body);
}

async function serveGraphJson(graphFilePath: string, res: ServerResponse): Promise<void> {
  const content = await readIfFound(graphFilePath);
  if (content === undefined) {
    sendResponse(res, {
      statusCode: HTTP_NOT_FOUND,
      contentType: "text/plain; charset=utf-8",
      body: "ramune をまだ実行していないため .ramune/graph.json が存在しない（ramune_start でグラフが生成される）",
    });
    return;
  }
  sendResponse(res, {
    statusCode: HTTP_OK,
    contentType: "application/json; charset=utf-8",
    body: content,
  });
}

async function serveStaticAsset(
  assetDir: string,
  urlPath: string,
  res: ServerResponse,
): Promise<void> {
  const candidate = resolveStaticPath(assetDir, urlPath);
  const bytes = candidate === undefined ? undefined : await readIfFound(candidate);
  if (candidate === undefined || bytes === undefined) {
    sendResponse(res, {
      statusCode: HTTP_NOT_FOUND,
      contentType: "text/plain; charset=utf-8",
      body: "Not Found",
    });
    return;
  }
  sendResponse(res, {
    statusCode: HTTP_OK,
    contentType: contentTypeFor(candidate),
    body: bytes,
  });
}

async function handleViewerRequest(
  ctx: ViewerContext,
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  if (req.method !== "GET" && req.method !== "HEAD") {
    sendResponse(res, {
      statusCode: HTTP_METHOD_NOT_ALLOWED,
      contentType: "text/plain; charset=utf-8",
      body: "Method Not Allowed",
    });
    return;
  }
  const requestPath = (req.url ?? "/").split("?")[0] ?? "/";
  if (requestPath === "/graph.json") {
    await serveGraphJson(ctx.graphFilePath, res);
    return;
  }
  await serveStaticAsset(ctx.assetDir, requestPath, res);
}

async function dispatchViewerRequest(
  ctx: ViewerContext,
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  try {
    await handleViewerRequest(ctx, req, res);
  } catch (error) {
    if (res.headersSent) {
      res.end();
      return;
    }
    sendResponse(res, {
      statusCode: HTTP_INTERNAL_ERROR,
      contentType: "text/plain; charset=utf-8",
      body: String(error),
    });
  }
}

async function listenHttp(server: http.Server, port: number): Promise<void> {
  // oxlint-disable-next-line promise/avoid-new -- Node http.Server.listen uses callback + error event
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", resolve);
  });
}

export async function runViewerCommand(args: readonly string[]): Promise<void> {
  const { port, cwd } = parsePortAndCwdArgs(args);
  const repositoryRoot = resolveCanonicalRepositoryRoot(cwd ?? process.cwd());
  const ctx: ViewerContext = {
    assetDir: resolveViewerAssetDir(),
    graphFilePath: path.join(repositoryRoot, GRAPH_FILE_RELATIVE_PATH),
  };

  const server = http.createServer((req, res) => {
    void dispatchViewerRequest(ctx, req, res);
  });

  await listenHttp(server, port);
  process.stdout.write(`ramune viewer listening on http://127.0.0.1:${String(port)}/\n`);

  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.on(signal, () => {
      server.close(() => {
        process.exit(0);
      });
    });
  }
}
