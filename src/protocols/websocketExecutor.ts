import WebSocket from "ws";
import type { NormalizedResult, ProtocolTestInput } from "../domain/models.js";
import { wsCloseCodeToStatus } from "../domain/statusMap.js";
import { DEFAULT_TIMEOUT_MS, nowIso, safeJsonParse, toErrorMessage } from "../utils/helpers.js";
import { generateEquivalentCommands } from "./commandGenerator.js";

const buildHeaders = (test: ProtocolTestInput): Record<string, string> => {
  const headers = { ...(test.headers ?? {}) };

  if (test.bearerToken) {
    headers.Authorization = `Bearer ${test.bearerToken}`;
  }

  if (test.cookies && Object.keys(test.cookies).length > 0) {
    headers.Cookie = Object.entries(test.cookies)
      .map(([k, v]) => `${k}=${v}`)
      .join("; ");
  }

  return headers;
};

export const executeWebsocket = async (
  test: ProtocolTestInput,
  detectedBy: string
): Promise<NormalizedResult> => {
  const started = Date.now();
  const timeoutMs = test.ws?.timeoutMs ?? test.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  return new Promise((resolveResult) => {
    const ws = new WebSocket(test.url, {
      headers: buildHeaders(test)
    });

    let done = false;
    let closeCode = 1000;

    const finish = (result: NormalizedResult): void => {
      if (done) {
        return;
      }
      done = true;
      try {
        ws.close();
      } catch {
        // no-op
      }
      resolveResult(result);
    };

    const timeout = setTimeout(() => {
      finish({
        id: test.id,
        name: test.name,
        protocol: "websocket",
        detectedBy,
        status: "timeout",
        statusCode: 0,
        statusMessage: "WebSocket response timeout",
        durationMs: Date.now() - started,
        timestamp: nowIso(),
        errors: [{ code: "TIMEOUT", message: `No message within ${timeoutMs}ms` }],
        commands: generateEquivalentCommands("websocket", test)
      });
    }, timeoutMs);

    ws.on("open", () => {
      if (test.ws?.message !== undefined) {
        const outbound =
          typeof test.ws.message === "string" ? test.ws.message : JSON.stringify(test.ws.message);
        ws.send(outbound);
      }
    });

    ws.on("message", (data) => {
      const text = typeof data === "string" ? data : data.toString("utf8");
      const expectContains = test.ws?.expectContains;
      const ok = expectContains ? text.includes(expectContains) : true;

      clearTimeout(timeout);
      finish({
        id: test.id,
        name: test.name,
        protocol: "websocket",
        detectedBy,
        status: ok ? "success" : "error",
        statusCode: 1000,
        statusMessage: ok ? "Message received" : "Expected content not found in response",
        durationMs: Date.now() - started,
        timestamp: nowIso(),
        responseBody: safeJsonParse(text),
        commands: generateEquivalentCommands("websocket", test),
        errors: ok
          ? undefined
          : [
              {
                code: "EXPECTATION_FAILED",
                message: `Expected response to contain: ${expectContains}`
              }
            ]
      });
    });

    ws.on("close", (code) => {
      closeCode = code;
      if (!done) {
        clearTimeout(timeout);
        finish({
          id: test.id,
          name: test.name,
          protocol: "websocket",
          detectedBy,
          status: wsCloseCodeToStatus(code),
          statusCode: code,
          statusMessage: code === 1000 ? "Closed normally" : `Closed with code ${code}`,
          durationMs: Date.now() - started,
          timestamp: nowIso(),
          commands: generateEquivalentCommands("websocket", test)
        });
      }
    });

    ws.on("error", (error) => {
      clearTimeout(timeout);
      finish({
        id: test.id,
        name: test.name,
        protocol: "websocket",
        detectedBy,
        status: closeCode === 1000 ? "error" : "connection_failed",
        statusCode: closeCode || 0,
        statusMessage: "WebSocket connection error",
        durationMs: Date.now() - started,
        timestamp: nowIso(),
        errors: [{ code: "WS_ERROR", message: toErrorMessage(error), details: error }],
        commands: generateEquivalentCommands("websocket", test)
      });
    });
  });
};
