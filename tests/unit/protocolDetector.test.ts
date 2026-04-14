import { describe, expect, it } from "vitest";
import { detectProtocol } from "../../src/detection/protocolDetector.js";

describe("detectProtocol", () => {
  it("detects rest by default", () => {
    const result = detectProtocol({ url: "https://example.com" });
    expect(result.protocol).toBe("rest");
  });

  it("detects graphql from query", () => {
    const result = detectProtocol({
      url: "https://example.com/graphql",
      query: "query { ping }"
    });
    expect(result.protocol).toBe("graphql");
  });

  it("detects grpc from rpc fields", () => {
    const result = detectProtocol({
      url: "https://example.com",
      rpcMethod: "pkg.Svc/Call"
    });
    expect(result.protocol).toBe("grpc");
  });

  it("detects websocket from ws scheme", () => {
    const result = detectProtocol({ url: "wss://example.com/socket" });
    expect(result.protocol).toBe("websocket");
  });
});
