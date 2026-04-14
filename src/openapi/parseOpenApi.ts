import SwaggerParser from "@apidevtools/swagger-parser";

export interface OpenApiEndpoint {
  method: string;
  path: string;
  operationId?: string;
  summary?: string;
}

export interface OpenApiDiscoveryResult {
  title?: string;
  version?: string;
  endpoints: OpenApiEndpoint[];
}

export const parseOpenApi = async (specUrl: string): Promise<OpenApiDiscoveryResult> => {
  const api = await SwaggerParser.validate(specUrl);
  const paths = api.paths ?? {};
  const endpoints: OpenApiEndpoint[] = [];

  for (const [path, pathValue] of Object.entries(paths)) {
    if (!pathValue || typeof pathValue !== "object") {
      continue;
    }

    const methods = ["get", "post", "put", "patch", "delete", "head", "options"] as const;
    for (const method of methods) {
      const operation = (pathValue as Record<string, unknown>)[method] as
        | { operationId?: string; summary?: string }
        | undefined;

      if (!operation) {
        continue;
      }

      endpoints.push({
        method: method.toUpperCase(),
        path,
        operationId: operation.operationId,
        summary: operation.summary
      });
    }
  }

  return {
    title: api.info?.title,
    version: api.info?.version,
    endpoints
  };
};
