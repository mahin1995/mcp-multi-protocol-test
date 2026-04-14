import type { DetectionInfo, Protocol, ProtocolTestInput } from "../domain/models.js";

const graphqlMethodSet = new Set(["query", "mutation", "subscription"]);

export const detectProtocol = (test: ProtocolTestInput): DetectionInfo => {
  if (test.protocol && test.protocol !== "auto") {
    return { protocol: test.protocol, reason: "explicit_protocol" };
  }

  let scheme = "";
  try {
    scheme = new URL(test.url).protocol.replace(":", "").toLowerCase();
  } catch {
    scheme = "";
  }

  if (scheme === "grpc" || scheme === "grpcs") {
    return { protocol: "grpc", reason: "url_scheme" };
  }

  if (scheme === "ws" || scheme === "wss") {
    return { protocol: "websocket", reason: "url_scheme" };
  }

  if (test.query || (typeof test.body === "object" && test.body !== null && "query" in test.body)) {
    return { protocol: "graphql", reason: "graphql_payload" };
  }

  if (test.method && graphqlMethodSet.has(test.method.toLowerCase())) {
    return { protocol: "graphql", reason: "graphql_method" };
  }

  if (test.rpcMethod || test.protoFile) {
    return { protocol: "grpc", reason: "grpc_fields" };
  }

  if (test.ws?.message !== undefined) {
    return { protocol: "websocket", reason: "websocket_options" };
  }

  return { protocol: "rest", reason: "default_rest" };
};

export const isHttpProtocol = (protocol: Protocol): boolean => {
  return protocol === "rest" || protocol === "graphql";
};
