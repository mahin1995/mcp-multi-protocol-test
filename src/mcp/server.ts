import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { GracefulShutdownController } from "../lifecycle/gracefulShutdown.js";
import { runDiscoverOpenApi, discoverOpenApiToolSchema } from "./tools/discoverOpenApi.js";
import { runBatchTests, runBatchTestsToolSchema } from "./tools/runBatchTests.js";

export interface MultiProtocolServerOptions {
  allowPrivateTargets?: boolean;
}

const toMcpResponse = (payload: unknown, isError = false): CallToolResult => {
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(payload, null, 2)
      }
    ],
    isError
  };
};

export class MultiProtocolMcpServer {
  private readonly server: McpServer;
  private readonly shutdownController: GracefulShutdownController;
  private transport?: StdioServerTransport;
  private readonly allowPrivateTargets: boolean;

  public constructor(options?: MultiProtocolServerOptions) {
    this.allowPrivateTargets = options?.allowPrivateTargets ?? true;

    this.server = new McpServer(
      {
        name: "mcp-multi-protocol-test",
        version: "0.1.0"
      }
    );

    this.shutdownController = new GracefulShutdownController();
    this.shutdownController.register({
      close: async () => {
        await this.server.close();
      }
    });

    this.server.registerTool(
      runBatchTestsToolSchema.name,
      {
        description: runBatchTestsToolSchema.description,
        inputSchema: {
          tests: z
            .array(
              z.object({
                id: z.string().optional(),
                name: z.string().optional(),
                url: z.string().url(),
                protocol: z.enum(["auto", "rest", "graphql", "grpc", "websocket"]).optional(),
                method: z.string().optional(),
                body: z.any().optional(),
                query: z.string().optional(),
                variables: z.record(z.any()).optional(),
                headers: z.record(z.string()).optional(),
                bearerToken: z.string().optional(),
                cookies: z.record(z.string()).optional(),
                grpcMetadata: z.record(z.string()).optional(),
                rpcMethod: z.string().optional(),
                protoFile: z.string().optional(),
                timeoutMs: z.number().int().min(100).max(300000).optional(),
                verifyTls: z.boolean().optional(),
                ws: z
                  .object({
                    message: z.any().optional(),
                    expectContains: z.string().optional(),
                    timeoutMs: z.number().int().min(100).max(300000).optional()
                  })
                  .optional(),
                openApiUrl: z.string().url().optional()
              })
            )
            .min(1),
          defaults: z
            .object({
              id: z.string().optional(),
              name: z.string().optional(),
              protocol: z.enum(["auto", "rest", "graphql", "grpc", "websocket"]).optional(),
              method: z.string().optional(),
              body: z.any().optional(),
              query: z.string().optional(),
              variables: z.record(z.any()).optional(),
              headers: z.record(z.string()).optional(),
              bearerToken: z.string().optional(),
              cookies: z.record(z.string()).optional(),
              grpcMetadata: z.record(z.string()).optional(),
              rpcMethod: z.string().optional(),
              protoFile: z.string().optional(),
              timeoutMs: z.number().int().min(100).max(300000).optional(),
              verifyTls: z.boolean().optional(),
              ws: z
                .object({
                  message: z.any().optional(),
                  expectContains: z.string().optional(),
                  timeoutMs: z.number().int().min(100).max(300000).optional()
                })
                .optional(),
              openApiUrl: z.string().url().optional()
            })
            .optional(),
          autoShutdown: z.boolean().optional(),
          concurrency: z.number().int().min(1).max(10).optional()
        }
      },
      async (args: unknown) => {
        try {
          const result = await runBatchTests(args, {
            allowPrivateTargets: this.allowPrivateTargets,
            onBatchComplete: () => {
              setTimeout(() => {
                void this.shutdownController.shutdown();
              }, 0);
            }
          });

          return toMcpResponse(result);
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          return toMcpResponse({ error: message }, true);
        }
      }
    );

    this.server.registerTool(
      discoverOpenApiToolSchema.name,
      {
        description: discoverOpenApiToolSchema.description,
        inputSchema: {
          specUrl: z.string().url()
        }
      },
      async (args: { specUrl: string }) => {
        try {
          const result = await runDiscoverOpenApi(args);
          return toMcpResponse(result);
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          return toMcpResponse({ error: message }, true);
        }
      }
    );
  }

  public async start(): Promise<void> {
    this.transport = new StdioServerTransport();
    await this.server.connect(this.transport);
    this.shutdownController.attachProcessSignals();
  }

  public async close(): Promise<void> {
    await this.shutdownController.shutdown();
  }
}
