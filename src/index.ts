#!/usr/bin/env node

import { MultiProtocolMcpServer } from "./mcp/server.js";

const start = async (): Promise<void> => {
  const server = new MultiProtocolMcpServer({
    allowPrivateTargets: true
  });

  await server.start();
};

start().catch((error) => {
  const message = error instanceof Error ? error.stack ?? error.message : String(error);
  process.stderr.write(`${message}\n`);
  process.exit(1);
});
