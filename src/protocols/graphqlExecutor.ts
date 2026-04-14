import type { NormalizedResult, ProtocolTestInput } from "../domain/models.js";
import { DEFAULT_TIMEOUT_MS, nowIso, toErrorMessage } from "../utils/helpers.js";
import { generateEquivalentCommands } from "./commandGenerator.js";

const graphqlPayload = (test: ProtocolTestInput): Record<string, unknown> => {
  if (test.body && typeof test.body === "object" && test.body !== null) {
    return {
      ...(test.body as Record<string, unknown>),
      query: test.query ?? (test.body as Record<string, unknown>).query,
      variables: test.variables ?? (test.body as Record<string, unknown>).variables
    };
  }

  return {
    query: test.query,
    variables: test.variables
  };
};

const toHeaders = (test: ProtocolTestInput): Headers => {
  const headers = new Headers(test.headers ?? {});
  headers.set("Content-Type", "application/json");

  if (test.bearerToken) {
    headers.set("Authorization", `Bearer ${test.bearerToken}`);
  }

  if (test.cookies && Object.keys(test.cookies).length > 0) {
    headers.set(
      "Cookie",
      Object.entries(test.cookies)
        .map(([k, v]) => `${k}=${v}`)
        .join("; ")
    );
  }

  return headers;
};

export const executeGraphql = async (
  test: ProtocolTestInput,
  detectedBy: string
): Promise<NormalizedResult> => {
  const started = Date.now();
  const timeoutMs = test.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(test.url, {
      method: "POST",
      headers: toHeaders(test),
      body: JSON.stringify(graphqlPayload(test)),
      signal: controller.signal
    });

    const payload = (await response.json()) as {
      data?: unknown;
      errors?: Array<{ message?: string; [key: string]: unknown }>;
      [key: string]: unknown;
    };

    const hasGraphqlErrors = Array.isArray(payload.errors) && payload.errors.length > 0;
    const durationMs = Date.now() - started;
    const responseHeaders: Record<string, string> = {};
    response.headers.forEach((value, key) => {
      responseHeaders[key] = value;
    });

    return {
      id: test.id,
      name: test.name,
      protocol: "graphql",
      detectedBy,
      status: response.ok && !hasGraphqlErrors ? "success" : "error",
      statusCode: response.status,
      statusMessage: hasGraphqlErrors ? "GraphQL errors returned" : response.statusText || "OK",
      durationMs,
      timestamp: nowIso(),
      responseBody: payload,
      responseHeaders,
      errors: hasGraphqlErrors
        ? payload.errors?.map((entry) => ({
            code: "GRAPHQL_ERROR",
            message: entry.message ?? "GraphQL execution error",
            details: entry
          }))
        : undefined,
      commands: generateEquivalentCommands("graphql", test)
    };
  } catch (error) {
    const durationMs = Date.now() - started;
    const message = toErrorMessage(error);
    const isTimeout = error instanceof Error && error.name === "AbortError";

    return {
      id: test.id,
      name: test.name,
      protocol: "graphql",
      detectedBy,
      status: isTimeout ? "timeout" : "connection_failed",
      statusCode: 0,
      statusMessage: isTimeout ? "Request timed out" : "Connection failed",
      durationMs,
      timestamp: nowIso(),
      errors: [{ code: isTimeout ? "TIMEOUT" : "CONNECTION_FAILED", message }],
      commands: generateEquivalentCommands("graphql", test)
    };
  } finally {
    clearTimeout(timeout);
  }
};
