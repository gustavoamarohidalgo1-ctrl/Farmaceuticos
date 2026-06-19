const fs = require("fs");
const path = require("path");

const { partnerOpenApi } = require("../services/integrations");

function methodName(method, routePath) {
  const cleaned = `${method} ${routePath}`
    .replace(/[{}]/g, "")
    .replace(/\/api\/?/g, "/")
    .replace(/\/v1\/?/g, "/")
    .replace(/[^a-zA-Z0-9]+(.)/g, (_, char) => char.toUpperCase())
    .replace(/[^a-zA-Z0-9]/g, "");
  return cleaned.charAt(0).toLowerCase() + cleaned.slice(1);
}

function generateSdk(openApi) {
  const methods = [];
  Object.entries(openApi.paths || {}).forEach(([routePath, operations]) => {
    Object.keys(operations).forEach((method) => {
      const name = methodName(method, routePath);
      methods.push(`  ${name}(options = {}) {
    return request(buildPath("${routePath}", options.path), {
      body: options.body,
      headers: options.headers,
      method: "${method.toUpperCase()}",
      query: options.query,
      token: options.token
    });
  }`);
    });
  });

  return `// Generado por npm run sdk:generate desde /openapi.json.
export const DEFAULT_API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || "http://localhost:4000";

function buildPath(template, params = {}) {
  return Object.entries(params || {}).reduce(
    (path, [key, value]) => path.replace(new RegExp(\`\\\\{\${key}\\\\}\`, "g"), encodeURIComponent(String(value))),
    template
  );
}

function toQueryString(query = {}) {
  const params = Object.entries(query)
    .filter(([, value]) => value !== undefined && value !== null && value !== "")
    .map(([key, value]) => \`\${encodeURIComponent(key)}=\${encodeURIComponent(String(value))}\`)
    .join("&");
  return params ? \`?\${params}\` : "";
}

async function parseResponse(response) {
  const contentType = response.headers.get("content-type") || "";
  const payload = contentType.includes("application/json") ? await response.json() : await response.text();
  if (!response.ok) {
    const error = new Error(payload?.error || payload || "No se pudo completar la solicitud.");
    error.status = response.status;
    error.payload = payload;
    throw error;
  }
  return payload;
}

export function createApiClient({ baseUrl = DEFAULT_API_BASE_URL, fetchImpl = fetch } = {}) {
  async function request(path, { body, headers = {}, method = "GET", query, token } = {}) {
    const nextHeaders = { ...headers };
    if (body !== undefined) {
      nextHeaders["Content-Type"] = "application/json";
    }
    if (token) {
      nextHeaders.Authorization = \`Bearer \${token}\`;
    }
    const response = await fetchImpl(\`\${baseUrl}\${path}\${toQueryString(query)}\`, {
      body: body !== undefined ? JSON.stringify(body) : undefined,
      headers: nextHeaders,
      method
    });
    return parseResponse(response);
  }

  return {
${methods.join(",\n")}
  };
}
`;
}

function generateOpenApiSdk() {
  const outputPath = path.join(process.cwd(), "src", "apiClient.generated.js");
  fs.writeFileSync(outputPath, generateSdk(partnerOpenApi()));
  return outputPath;
}

if (require.main === module) {
  try {
    console.log(`SDK OpenAPI generado: ${generateOpenApiSdk()}`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = {
  generateSdk,
  generateOpenApiSdk
};
