import type { NormalizedStatus } from "./models.js";

export const grpcCodeToStatus: Record<number, NormalizedStatus> = {
  0: "success",
  1: "error",
  2: "error",
  3: "error",
  4: "timeout",
  5: "error",
  6: "error",
  7: "error",
  8: "error",
  9: "error",
  10: "error",
  11: "error",
  12: "error",
  13: "error",
  14: "connection_failed",
  15: "error",
  16: "error"
};

export const wsCloseCodeToStatus = (code: number): NormalizedStatus => {
  if (code === 1000) {
    return "success";
  }
  if (code === 1006) {
    return "connection_failed";
  }
  return "error";
};
