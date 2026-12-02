import { describe, it, expect } from "vitest";
import { checkRouteAuth } from "./check-route-auth.js";

const route = (RouteKey: string, auth = true) => ({
  Type: "AWS::ApiGatewayV2::Route",
  Properties: auth
    ? { RouteKey, AuthorizationType: "CUSTOM", AuthorizerId: { Ref: "HttpApiAuthorizerApiKeyAuth" } }
    : { RouteKey },
});

describe("checkRouteAuth", () => {
  it("passes when every non-public route is protected", () => {
    const report = checkRouteAuth({
      Resources: {
        A: route("GET /api/tasks"),
        B: route("GET /api/v2/tasks/{id}/comments"),
        C: route("GET /api/docs", false),
        D: route("GET /api/openapi.json", false),
        T: { Type: "AWS::DynamoDB::Table" },
      },
    });
    expect(report.protectedRoutes).toEqual(["GET /api/tasks", "GET /api/v2/tasks/{id}/comments"]);
    expect(report.unprotected).toEqual([]);
    expect(report.unexpectedlyProtected).toEqual([]);
  });

  it("flags a route without the authorizer", () => {
    const report = checkRouteAuth({ Resources: { A: route("DELETE /api/tasks/{id}", false) } });
    expect(report.unprotected).toEqual(["DELETE /api/tasks/{id}"]);
  });

  it("flags a public docs route that got protected", () => {
    const report = checkRouteAuth({ Resources: { A: route("GET /api/docs") } });
    expect(report.unexpectedlyProtected).toEqual(["GET /api/docs"]);
  });

  it("treats AuthorizationType NONE as unprotected", () => {
    const report = checkRouteAuth({
      Resources: {
        A: { Type: "AWS::ApiGatewayV2::Route", Properties: { RouteKey: "GET /api/tasks", AuthorizationType: "NONE" } },
      },
    });
    expect(report.unprotected).toEqual(["GET /api/tasks"]);
  });

  it("refuses to pass a template with no routes", () => {
    expect(() => checkRouteAuth({ Resources: {} })).toThrow(/No AWS::ApiGatewayV2::Route/);
  });
});
