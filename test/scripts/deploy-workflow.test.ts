import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const wf = readFileSync(resolve(import.meta.dirname, "../../.github/workflows/deploy.yml"), "utf8");
const body = wf.replace(/^\s*#.*$/gm, ""); // ignore comments

describe("deploy workflow gates (review)", () => {
  it("runs only manually, never on push", () => {
    expect(body).toMatch(/^on:\s*\n\s+workflow_dispatch:\s*$/m);
    expect(body).not.toMatch(/^\s+push:/m);
    expect(body).not.toMatch(/pull_request/);
  });

  it("deploys only from main, behind DEPLOY_ENABLED and a guard that requires reviewers on production", () => {
    expect(body).toMatch(/guard:\n\s+if: vars\.DEPLOY_ENABLED == 'true'/);
    expect(body).toContain("github.ref != 'refs/heads/main'");
    expect(body).toContain("environments/production");
    expect(body).toContain("node scripts/check-deploy-env.mjs production-env.json \"$OWNER\"");
    expect(body).toContain("OWNER: ${{ github.repository_owner }}");
    expect(body).toMatch(/deploy:\n\s+needs: guard\n\s+if: vars\.DEPLOY_ENABLED == 'true' && github\.ref == 'refs\/heads\/main'/);
    expect(body).toMatch(/environment:\n\s+name: production/);
  });

  it("uses Cloudflare credentials only in the deploy step", () => {
    expect(body.match(/secrets\.CLOUDFLARE_API_TOKEN/g)).toHaveLength(1);
  });
});
