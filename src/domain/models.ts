export type Protocol = "rest" | "graphql" | "grpc" | "websocket";
export type ProtocolOrAuto = Protocol | "auto";

export type NormalizedStatus =
  | "success"
  | "error"
  | "timeout"
  | "connection_failed"
  | "validation_error"
  | "protocol_error";

export interface WsOptions {
  message?: unknown;
  expectContains?: string;
  timeoutMs?: number;
}

export interface ProtocolTestInput {
  id?: string;
  name?: string;
  url: string;
  protocol?: ProtocolOrAuto;
  method?: string;
  body?: unknown;
  query?: string;
  variables?: Record<string, unknown>;
  headers?: Record<string, string>;
  bearerToken?: string;
  cookies?: Record<string, string>;
  grpcMetadata?: Record<string, string>;
  rpcMethod?: string;
  protoFile?: string;
  timeoutMs?: number;
  verifyTls?: boolean;
  ws?: WsOptions;
  openApiUrl?: string;
}

export interface BatchDefaults extends Omit<ProtocolTestInput, "url"> {}

export interface BatchRunInput {
  tests: ProtocolTestInput[];
  defaults?: BatchDefaults;
  autoShutdown?: boolean;
  concurrency?: number;
}

export interface DetectionInfo {
  protocol: Protocol;
  reason: string;
}

export interface EquivalentCommands {
  curl?: string;
  grpcurl?: string;
  wscat?: string;
  websocat?: string;
}

export interface NormalizedResult {
  id?: string;
  name?: string;
  protocol: Protocol;
  detectedBy: string;
  status: NormalizedStatus;
  statusCode: number;
  statusMessage: string;
  durationMs: number;
  timestamp: string;
  responseBody?: unknown;
  responseHeaders?: Record<string, string>;
  errors?: Array<{ code: string; message: string; details?: unknown }>;
  commands: EquivalentCommands;
  metadata?: Record<string, unknown>;
}

export interface BatchRunOutput {
  summary: {
    total: number;
    success: number;
    error: number;
    timeout: number;
    connectionFailed: number;
    validationError: number;
    protocolError: number;
    durationMs: number;
  };
  results: NormalizedResult[];
}
