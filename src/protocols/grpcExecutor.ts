import grpc from "@grpc/grpc-js";
import protoLoader from "@grpc/proto-loader";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type { NormalizedResult, ProtocolTestInput } from "../domain/models.js";
import { grpcCodeToStatus } from "../domain/statusMap.js";
import { DEFAULT_TIMEOUT_MS, nowIso, toErrorMessage } from "../utils/helpers.js";
import { generateEquivalentCommands } from "./commandGenerator.js";

const resolveProtoFile = async (protoFile: string): Promise<{ path: string; cleanup?: () => Promise<void> }> => {
  if (/^https?:\/\//i.test(protoFile)) {
    const response = await fetch(protoFile);
    if (!response.ok) {
      throw new Error(`Failed to download proto file: ${response.status} ${response.statusText}`);
    }

    const content = await response.text();
    const tempDir = await mkdtemp(join(tmpdir(), "mcp-grpc-proto-"));
    const filePath = join(tempDir, "service.proto");
    await writeFile(filePath, content, "utf8");

    return {
      path: filePath,
      cleanup: async () => {
        await rm(tempDir, { recursive: true, force: true });
      }
    };
  }

  const absolutePath = resolve(protoFile);
  await readFile(absolutePath, "utf8");
  return { path: absolutePath };
};

const resolveGrpcTarget = (url: string): { target: string; secure: boolean } => {
  try {
    const parsed = new URL(url);
    const secure = parsed.protocol === "grpcs:";
    return { target: parsed.host, secure };
  } catch {
    return { target: url, secure: false };
  }
};

const getServiceAndMethod = (rpcMethod: string): { servicePath: string; methodName: string } => {
  const parts = rpcMethod.split("/");
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    throw new Error("rpcMethod must be in format package.Service/Method");
  }

  return {
    servicePath: parts[0],
    methodName: parts[1]
  };
};

const resolveServiceConstructor = (
  loadedPackage: grpc.GrpcObject,
  servicePath: string
): grpc.ServiceClientConstructor => {
  const segments = servicePath.split(".");
  let cursor: unknown = loadedPackage;

  for (const segment of segments) {
    if (typeof cursor !== "object" || cursor === null || !(segment in cursor)) {
      throw new Error(`Could not find service path ${servicePath} in loaded proto package`);
    }
    cursor = (cursor as Record<string, unknown>)[segment];
  }

  if (typeof cursor !== "function") {
    throw new Error(`Service constructor for ${servicePath} is not callable`);
  }

  return cursor as grpc.ServiceClientConstructor;
};

export const executeGrpc = async (
  test: ProtocolTestInput,
  detectedBy: string
): Promise<NormalizedResult> => {
  const started = Date.now();
  const timeoutMs = test.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  if (!test.rpcMethod) {
    return {
      id: test.id,
      name: test.name,
      protocol: "grpc",
      detectedBy,
      status: "validation_error",
      statusCode: 3,
      statusMessage: "Missing rpcMethod",
      durationMs: Date.now() - started,
      timestamp: nowIso(),
      errors: [{ code: "VALIDATION_ERROR", message: "rpcMethod is required for gRPC tests" }],
      commands: generateEquivalentCommands("grpc", test)
    };
  }

  if (!test.protoFile) {
    return {
      id: test.id,
      name: test.name,
      protocol: "grpc",
      detectedBy,
      status: "validation_error",
      statusCode: 3,
      statusMessage: "Missing protoFile",
      durationMs: Date.now() - started,
      timestamp: nowIso(),
      errors: [{ code: "VALIDATION_ERROR", message: "protoFile is required for gRPC tests" }],
      commands: generateEquivalentCommands("grpc", test)
    };
  }

  let cleanup: (() => Promise<void>) | undefined;

  try {
    const proto = await resolveProtoFile(test.protoFile);
    cleanup = proto.cleanup;

    const packageDefinition = await protoLoader.load(proto.path, {
      keepCase: true,
      longs: String,
      enums: String,
      defaults: true,
      oneofs: true
    });

    const loadedPackage = grpc.loadPackageDefinition(packageDefinition);
    const { servicePath, methodName } = getServiceAndMethod(test.rpcMethod);
    const ServiceCtor = resolveServiceConstructor(loadedPackage, servicePath);
    const { target, secure } = resolveGrpcTarget(test.url);
    const credentials = secure ? grpc.credentials.createSsl() : grpc.credentials.createInsecure();

    const client = new ServiceCtor(target, credentials);
    const metadata = new grpc.Metadata();

    for (const [key, value] of Object.entries(test.grpcMetadata ?? {})) {
      metadata.set(key, value);
    }

    if (test.bearerToken) {
      metadata.set("authorization", `Bearer ${test.bearerToken}`);
    }

    if (test.headers) {
      for (const [key, value] of Object.entries(test.headers)) {
        metadata.set(key.toLowerCase(), value);
      }
    }

    const requestPayload = (test.body ?? {}) as object;
    const response = await new Promise<unknown>((resolvePromise, rejectPromise) => {
      const deadline = new Date(Date.now() + timeoutMs);
      const method = (client as unknown as Record<string, unknown>)[methodName];
      if (typeof method !== "function") {
        rejectPromise(new Error(`RPC method ${methodName} not found on ${servicePath}`));
        return;
      }

      (method as Function).call(
        client,
        requestPayload,
        metadata,
        { deadline },
        (error: grpc.ServiceError | null, result?: unknown) => {
          if (error) {
            rejectPromise(error);
            return;
          }
          resolvePromise(result);
        }
      );
    });

    client.close();

    return {
      id: test.id,
      name: test.name,
      protocol: "grpc",
      detectedBy,
      status: "success",
      statusCode: 0,
      statusMessage: "OK",
      durationMs: Date.now() - started,
      timestamp: nowIso(),
      responseBody: response,
      commands: generateEquivalentCommands("grpc", test)
    };
  } catch (error) {
    const err = error as grpc.ServiceError & { code?: number };
    const code = typeof err.code === "number" ? err.code : 2;

    return {
      id: test.id,
      name: test.name,
      protocol: "grpc",
      detectedBy,
      status: grpcCodeToStatus[code] ?? "protocol_error",
      statusCode: code,
      statusMessage: err.details || "gRPC error",
      durationMs: Date.now() - started,
      timestamp: nowIso(),
      errors: [{ code: `GRPC_${code}`, message: toErrorMessage(error), details: err }],
      commands: generateEquivalentCommands("grpc", test)
    };
  } finally {
    if (cleanup) {
      await cleanup();
    }
  }
};
