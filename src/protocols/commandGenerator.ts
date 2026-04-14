import type { EquivalentCommands, Protocol, ProtocolTestInput } from "../domain/models.js";
import { cookieHeaderValue } from "../utils/helpers.js";

const shellQuote = (value: string): string => {
  return `'${value.replace(/'/g, `'\\''`)}'`;
};

const headersToFlags = (headers: Record<string, string>): string => {
  return Object.entries(headers)
    .map(([key, value]) => `-H ${shellQuote(`${key}: ${value}`)}`)
    .join(" ");
};

const buildHeaders = (test: ProtocolTestInput): Record<string, string> => {
  const headers: Record<string, string> = { ...(test.headers ?? {}) };

  if (test.bearerToken) {
    headers.Authorization = `Bearer ${test.bearerToken}`;
  }

  const cookieValue = cookieHeaderValue(test.cookies);
  if (cookieValue) {
    headers.Cookie = cookieValue;
  }

  return headers;
};

const normalizeGrpcTarget = (url: string): string => {
  try {
    const parsed = new URL(url);
    return parsed.host;
  } catch {
    return url;
  }
};

export const generateEquivalentCommands = (
  protocol: Protocol,
  test: ProtocolTestInput
): EquivalentCommands => {
  const headers = buildHeaders(test);
  const headerFlags = headersToFlags(headers);
  const bodyValue =
    test.query !== undefined
      ? JSON.stringify({ query: test.query, variables: test.variables ?? {} })
      : test.body !== undefined
        ? JSON.stringify(test.body)
        : "";

  if (protocol === "rest" || protocol === "graphql") {
    const method = (test.method ?? "POST").toUpperCase();
    const parts = ["curl", "-X", method, shellQuote(test.url)];
    if (headerFlags.length > 0) {
      parts.push(headerFlags);
    }
    if (bodyValue) {
      parts.push("-d", shellQuote(bodyValue));
    }
    return { curl: parts.join(" ") };
  }

  if (protocol === "grpc") {
    const grpcHeaders = {
      ...headers,
      ...(test.grpcMetadata ?? {})
    };
    const grpcHeaderFlags = headersToFlags(grpcHeaders);
    const target = normalizeGrpcTarget(test.url);
    const method = test.rpcMethod ?? "package.Service/Method";
    const args = ["grpcurl"];

    try {
      const protocolName = new URL(test.url).protocol;
      if (protocolName === "grpc:") {
        args.push("-plaintext");
      }
    } catch {
      args.push("-plaintext");
    }

    if (test.protoFile) {
      args.push("-proto", shellQuote(test.protoFile));
    }
    if (grpcHeaderFlags.length > 0) {
      args.push(grpcHeaderFlags);
    }
    if (bodyValue) {
      args.push("-d", shellQuote(bodyValue));
    }
    args.push(shellQuote(target), shellQuote(method));

    return { grpcurl: args.join(" ") };
  }

  const wsHeaders = headerFlags.length > 0 ? ` ${headerFlags}` : "";
  const message =
    test.ws?.message !== undefined
      ? ` -x ${shellQuote(typeof test.ws.message === "string" ? test.ws.message : JSON.stringify(test.ws.message))}`
      : "";

  return {
    wscat: `wscat -c ${shellQuote(test.url)}${wsHeaders}${message}`,
    websocat: `websocat${wsHeaders} ${shellQuote(test.url)}`
  };
};
