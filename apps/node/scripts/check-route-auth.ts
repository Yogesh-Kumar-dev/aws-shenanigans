// Safety net for serverless-global-authorizer.
//
// The plugin is unmaintained and doesn't declare Serverless v4 support. If a
// future Serverless release stops running its hook, routes would deploy with NO
// authorizer and nothing would error. This script reads the CloudFormation
// template that `serverless package` produced and fails if any route other than
// the public docs routes is missing the custom authorizer.
//
//   pnpm exec serverless package && pnpm check:auth
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export const PUBLIC_ROUTES = ["GET /api/docs", "GET /api/openapi.json"];

const TEMPLATE_PATH = ".serverless/cloudformation-template-update-stack.json";

type Resource = { Type: string; Properties?: Record<string, unknown> };
type Template = { Resources?: Record<string, Resource> };

export type RouteAuthReport = {
  protectedRoutes: string[];
  unprotected: string[];
  unexpectedlyProtected: string[];
};

export function checkRouteAuth(template: Template, publicRoutes = PUBLIC_ROUTES): RouteAuthReport {
  const routes = Object.values(template.Resources ?? {}).filter(
    (r) => r.Type === "AWS::ApiGatewayV2::Route",
  );
  if (routes.length === 0) {
    throw new Error("No AWS::ApiGatewayV2::Route resources found in the template");
  }

  const report: RouteAuthReport = { protectedRoutes: [], unprotected: [], unexpectedlyProtected: [] };
  for (const { Properties: props = {} } of routes) {
    const key = String(props.RouteKey);
    const hasAuth = props.AuthorizationType === "CUSTOM" && props.AuthorizerId !== undefined;
    const isPublic = publicRoutes.includes(key);

    if (hasAuth && isPublic) report.unexpectedlyProtected.push(key);
    else if (hasAuth) report.protectedRoutes.push(key);
    else if (!isPublic) report.unprotected.push(key);
  }
  return report;
}

function main(): void {
  const template = JSON.parse(readFileSync(TEMPLATE_PATH, "utf8")) as Template;
  const report = checkRouteAuth(template);

  console.log(`${report.protectedRoutes.length} routes protected by the authorizer.`);
  if (report.unexpectedlyProtected.length > 0) {
    console.error("Public routes that are protected (Swagger UI would break):");
    report.unexpectedlyProtected.forEach((r) => console.error(`  ${r}`));
  }
  if (report.unprotected.length > 0) {
    console.error("Routes WITHOUT the authorizer:");
    report.unprotected.forEach((r) => console.error(`  ${r}`));
  }
  if (report.unprotected.length > 0 || report.unexpectedlyProtected.length > 0) {
    process.exit(1);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main();
}
