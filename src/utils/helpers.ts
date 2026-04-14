import type { ProtocolTestInput } from "../domain/models.js";

export const DEFAULT_TIMEOUT_MS = 30000;

export const nowIso = (): string => new Date().toISOString();

export const toErrorMessage = (error: unknown): string => {
  if (error instanceof Error) {
    return error.message;
  }
  return String(error);
};

export const stripAutoProtocol = (protocol?: string): string | undefined => {
  if (!protocol || protocol === "auto") {
    return undefined;
  }
  return protocol;
};

export const mergeTestWithDefaults = (
  input: ProtocolTestInput,
  defaults?: Omit<ProtocolTestInput, "url">
): ProtocolTestInput => {
  const mergedHeaders = { ...(defaults?.headers ?? {}), ...(input.headers ?? {}) };
  const mergedCookies = { ...(defaults?.cookies ?? {}), ...(input.cookies ?? {}) };
  const mergedGrpcMetadata = {
    ...(defaults?.grpcMetadata ?? {}),
    ...(input.grpcMetadata ?? {})
  };

  return {
    ...defaults,
    ...input,
    headers: Object.keys(mergedHeaders).length > 0 ? mergedHeaders : undefined,
    cookies: Object.keys(mergedCookies).length > 0 ? mergedCookies : undefined,
    grpcMetadata:
      Object.keys(mergedGrpcMetadata).length > 0 ? mergedGrpcMetadata : undefined
  };
};

export const cookieHeaderValue = (cookies?: Record<string, string>): string | undefined => {
  if (!cookies || Object.keys(cookies).length === 0) {
    return undefined;
  }

  return Object.entries(cookies)
    .map(([k, v]) => `${k}=${v}`)
    .join("; ");
};

export const safeJsonParse = (value: string): unknown => {
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
};
