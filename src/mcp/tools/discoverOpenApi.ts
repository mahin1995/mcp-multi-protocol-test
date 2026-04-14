import { parseOpenApi } from "../../openapi/parseOpenApi.js";

export interface DiscoverOpenApiInput {
  specUrl: string;
}

export const discoverOpenApiToolSchema = {
  name: "discover_openapi",
  description: "Fetch an OpenAPI or Swagger URL and list available endpoints.",
  inputSchema: {
    type: "object",
    properties: {
      specUrl: {
        type: "string",
        description: "Public or private OpenAPI/Swagger URL"
      }
    },
    required: ["specUrl"],
    additionalProperties: false
  }
};

export const runDiscoverOpenApi = async (input: DiscoverOpenApiInput) => {
  const data = await parseOpenApi(input.specUrl);

  return {
    specUrl: input.specUrl,
    title: data.title,
    version: data.version,
    count: data.endpoints.length,
    endpoints: data.endpoints
  };
};
