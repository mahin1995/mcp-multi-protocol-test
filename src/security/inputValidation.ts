import { z } from "zod";
import type { BatchRunInput } from "../domain/models.js";

const stringRecordSchema = z.record(z.string());

const wsOptionsSchema = z
  .object({
    message: z.any().optional(),
    expectContains: z.string().optional(),
    timeoutMs: z.number().int().min(100).max(300000).optional()
  })
  .optional();

const testInputSchema = z.object({
  id: z.string().max(200).optional(),
  name: z.string().max(200).optional(),
  url: z.string().min(1).url(),
  protocol: z.enum(["auto", "rest", "graphql", "grpc", "websocket"]).optional(),
  method: z.string().max(20).optional(),
  body: z.any().optional(),
  query: z.string().optional(),
  variables: z.record(z.any()).optional(),
  headers: stringRecordSchema.optional(),
  bearerToken: z.string().max(8192).optional(),
  cookies: stringRecordSchema.optional(),
  grpcMetadata: stringRecordSchema.optional(),
  rpcMethod: z.string().max(500).optional(),
  protoFile: z.string().optional(),
  timeoutMs: z.number().int().min(100).max(300000).optional(),
  verifyTls: z.boolean().optional(),
  ws: wsOptionsSchema,
  openApiUrl: z.string().url().optional()
});

const defaultsSchema = testInputSchema.partial().omit({ url: true });

const batchSchema = z.object({
  tests: z.array(testInputSchema).min(1).max(200),
  defaults: defaultsSchema.optional(),
  autoShutdown: z.boolean().optional(),
  concurrency: z.number().int().min(1).max(10).optional()
});

const PRIVATE_HOST_PATTERNS = [
  /^localhost$/i,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^::1$/,
  /^0:0:0:0:0:0:0:1$/
];

export const validateBatchInput = (
  input: unknown,
  allowPrivateTargets: boolean
): BatchRunInput => {
  const parsed = batchSchema.parse(input);

  if (!allowPrivateTargets) {
    for (const test of parsed.tests) {
      const host = new URL(test.url).hostname;
      if (PRIVATE_HOST_PATTERNS.some((pattern) => pattern.test(host))) {
        throw new Error(`Blocked private target host: ${host}`);
      }
    }
  }

  return parsed;
};
