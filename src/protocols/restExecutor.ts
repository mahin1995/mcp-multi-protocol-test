import type { NormalizedResult, ProtocolTestInput } from "../domain/models.js";
import { DEFAULT_TIMEOUT_MS, nowIso, safeJsonParse, toErrorMessage } from "../utils/helpers.js";
import { generateEquivalentCommands } from "./commandGenerator.js";

const toHeaders = (test: ProtocolTestInput): Headers => {
  const headers = new Headers(test.headers ?? {});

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

  if (!headers.has("Content-Type") && test.body !== undefined) {
    headers.set("Content-Type", "application/json");
  }

  return headers;
};

export const executeRest = async (
  test: ProtocolTestInput,
  detectedBy: string
): Promise<NormalizedResult> => {
  const started = Date.now();
  const timeoutMs = test.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const method = (test.method ?? (test.body !== undefined ? "POST" : "GET")).toUpperCase();

    const response = await fetch(test.url, {
      method,
      headers: toHeaders(test),
      body: test.body !== undefined ? JSON.stringify(test.body) : undefined,
      signal: controller.signal
    });

    const text = await response.text();
    const durationMs = Date.now() - started;
    const responseHeaders: Record<string, string> = {};
    response.headers.forEach((value, key) => {
      responseHeaders[key] = value;
    });

    return {
      id: test.id,
      name: test.name,
      protocol: "rest",
      detectedBy,
      status: response.ok ? "success" : "error",
      statusCode: response.status,
      statusMessage: response.statusText || (response.ok ? "OK" : "HTTP Error"),
      durationMs,
      timestamp: nowIso(),
      responseBody: safeJsonParse(text),
      responseHeaders,
      commands: generateEquivalentCommands("rest", test)
    };
  } catch (error) {
    const durationMs = Date.now() - started;
    const message = toErrorMessage(error);
    const isTimeout = error instanceof Error && error.name === "AbortError";

    return {
      id: test.id,
      name: test.name,
      protocol: "rest",
      detectedBy,
      status: isTimeout ? "timeout" : "connection_failed",
      statusCode: 0,
      statusMessage: isTimeout ? "Request timed out" : "Connection failed",
      durationMs,
      timestamp: nowIso(),
      errors: [{ code: isTimeout ? "TIMEOUT" : "CONNECTION_FAILED", message }],
      commands: generateEquivalentCommands("rest", test)
    };
  } finally {
    clearTimeout(timeout);
  }
};
