import type {
  BatchRunInput,
  BatchRunOutput,
  NormalizedResult,
  Protocol,
  ProtocolTestInput
} from "../../domain/models.js";
import { detectProtocol } from "../../detection/protocolDetector.js";
import { executeGraphql } from "../../protocols/graphqlExecutor.js";
import { executeGrpc } from "../../protocols/grpcExecutor.js";
import { executeRest } from "../../protocols/restExecutor.js";
import { executeWebsocket } from "../../protocols/websocketExecutor.js";
import { validateBatchInput } from "../../security/inputValidation.js";
import { mergeTestWithDefaults } from "../../utils/helpers.js";

export interface BatchRunOptions {
  allowPrivateTargets: boolean;
  onBatchComplete?: () => void;
}

export const runBatchTestsToolSchema = {
  name: "run_batch_tests",
  description:
    "Run batch tests for REST, GraphQL, gRPC unary, and WebSocket. Supports headers, bearer token, cookies, and grpc metadata.",
  inputSchema: {
    type: "object",
    properties: {
      tests: {
        type: "array",
        items: {
          type: "object",
          properties: {
            id: { type: "string" },
            name: { type: "string" },
            url: { type: "string" },
            protocol: {
              type: "string",
              enum: ["auto", "rest", "graphql", "grpc", "websocket"]
            },
            method: { type: "string" },
            body: {},
            query: { type: "string" },
            variables: { type: "object" },
            headers: { type: "object", additionalProperties: { type: "string" } },
            bearerToken: { type: "string" },
            cookies: { type: "object", additionalProperties: { type: "string" } },
            grpcMetadata: { type: "object", additionalProperties: { type: "string" } },
            rpcMethod: { type: "string" },
            protoFile: { type: "string" },
            timeoutMs: { type: "number" },
            verifyTls: { type: "boolean" },
            ws: {
              type: "object",
              properties: {
                message: {},
                expectContains: { type: "string" },
                timeoutMs: { type: "number" }
              }
            },
            openApiUrl: { type: "string" }
          },
          required: ["url"],
          additionalProperties: false
        }
      },
      defaults: { type: "object" },
      autoShutdown: { type: "boolean" },
      concurrency: { type: "number" }
    },
    required: ["tests"],
    additionalProperties: false
  }
};

const summarize = (results: NormalizedResult[], durationMs: number): BatchRunOutput["summary"] => {
  const summary = {
    total: results.length,
    success: 0,
    error: 0,
    timeout: 0,
    connectionFailed: 0,
    validationError: 0,
    protocolError: 0,
    durationMs
  };

  for (const result of results) {
    if (result.status === "success") {
      summary.success += 1;
      continue;
    }
    if (result.status === "error") {
      summary.error += 1;
      continue;
    }
    if (result.status === "timeout") {
      summary.timeout += 1;
      continue;
    }
    if (result.status === "connection_failed") {
      summary.connectionFailed += 1;
      continue;
    }
    if (result.status === "validation_error") {
      summary.validationError += 1;
      continue;
    }
    summary.protocolError += 1;
  }

  return summary;
};

const runSingleTest = async (test: ProtocolTestInput, protocol: Protocol, detectedBy: string) => {
  if (protocol === "rest") {
    return executeRest(test, detectedBy);
  }
  if (protocol === "graphql") {
    return executeGraphql(test, detectedBy);
  }
  if (protocol === "grpc") {
    return executeGrpc(test, detectedBy);
  }
  return executeWebsocket(test, detectedBy);
};

const mapWithConcurrency = async <TIn, TOut>(
  items: TIn[],
  concurrency: number,
  mapper: (item: TIn, index: number) => Promise<TOut>
): Promise<TOut[]> => {
  const results: TOut[] = new Array(items.length);
  let currentIndex = 0;

  const worker = async () => {
    while (currentIndex < items.length) {
      const index = currentIndex;
      currentIndex += 1;
      results[index] = await mapper(items[index], index);
    }
  };

  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => worker());
  await Promise.all(workers);
  return results;
};

export const runBatchTests = async (
  rawInput: unknown,
  options: BatchRunOptions
): Promise<BatchRunOutput> => {
  const started = Date.now();
  const input = validateBatchInput(rawInput, options.allowPrivateTargets) as BatchRunInput;

  const tests = input.tests.map((test) => mergeTestWithDefaults(test, input.defaults));
  const concurrency = input.concurrency ?? 1;

  const results = await mapWithConcurrency(tests, concurrency, async (test) => {
    const detection = detectProtocol(test);
    return runSingleTest(test, detection.protocol, detection.reason);
  });

  const durationMs = Date.now() - started;
  const summary = summarize(results, durationMs);

  if (input.autoShutdown ?? true) {
    options.onBatchComplete?.();
  }

  return {
    summary,
    results
  };
};
