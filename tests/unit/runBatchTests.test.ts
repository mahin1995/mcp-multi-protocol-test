import { describe, expect, it } from "vitest";
import { runBatchTests } from "../../src/mcp/tools/runBatchTests.js";

describe("runBatchTests", () => {
  it("returns validation error for grpc test without rpc config", async () => {
    const output = await runBatchTests(
      {
        autoShutdown: false,
        tests: [
          {
            url: "grpc://localhost:50051",
            protocol: "grpc"
          }
        ]
      },
      {
        allowPrivateTargets: true
      }
    );

    expect(output.summary.total).toBe(1);
    expect(output.results[0].status).toBe("validation_error");
  });
});
