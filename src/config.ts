import path from "node:path";

export const config = {
  port: 3000,
  dataDir: path.join(process.cwd(), "data"),
  deliveryDelayMs: 20_000,
  sseRetryMs: 5_000,
  sseHeartbeatMs: 15_000,
} as const;
