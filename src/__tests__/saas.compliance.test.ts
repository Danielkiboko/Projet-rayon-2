import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

function walkRouteFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkRouteFiles(full));
    } else if (entry.isFile() && entry.name === "route.ts") {
      results.push(full);
    }
  }
  return results.sort();
}

describe("SaaS Architecture & RBAC Guard Compliance", () => {
  const root = process.cwd();

  it("enforces standardized @/server/guards on 100% of admin API routes", () => {
    const adminRoutes = walkRouteFiles(path.join(root, "src/app/api/admin"));
    expect(adminRoutes.length).toBeGreaterThanOrEqual(17);

    const officialGuardRegex =
      /\b(requireAnyStaffPermission|requireStaffPermission|requireFullAdminCaller|requireSuperAdminCaller|requireAdminCaller)\b/;

    const unguarded: string[] = [];
    for (const file of adminRoutes) {
      const content = fs.readFileSync(file, "utf8");
      if (!officialGuardRegex.test(content)) {
        unguarded.push(path.relative(root, file));
      }
    }
    expect(unguarded).toEqual([]);
  });

  it("forbids query-string ?secret= auth on all cron routes", () => {
    const cronRoutes = walkRouteFiles(path.join(root, "src/app/api/cron"));
    expect(cronRoutes.length).toBeGreaterThanOrEqual(4);

    for (const file of cronRoutes) {
      const content = fs.readFileSync(file, "utf8");
      expect(content, `${path.relative(root, file)} must not accept ?secret=`).not.toMatch(
        /searchParams\.get\(\s*["']secret["']\s*\)/
      );
      expect(content, `${path.relative(root, file)} must enforce Bearer/cron guard`).toMatch(
        /(requireCronOrAdminCaller|Bearer\s+\$\{|CRON_SECRET)/
      );
    }
  });

  it("forbids payment simulation backdoors anywhere in src/app/api", () => {
    const apiRoutes = walkRouteFiles(path.join(root, "src/app/api"));
    for (const file of apiRoutes) {
      const content = fs.readFileSync(file, "utf8");
      expect(content, `${path.relative(root, file)} contains ALLOW_PAYMENT_SIMULATION`).not.toContain(
        "ALLOW_PAYMENT_SIMULATION"
      );
    }
  });

  it("forbids hardcoded tenant names or personal emails anywhere in src/", () => {
    const walkTs = (dir: string): string[] => {
      if (!fs.existsSync(dir)) return [];
      const out: string[] = [];
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.name === "__tests__") continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) out.push(...walkTs(full));
        else if (entry.isFile() && /\.(ts|tsx)$/.test(entry.name)) out.push(full);
      }
      return out;
    };

    const forbidden = /(mutamulis|sumaililaurent4@gmail\.com|daniel\.k@telkosh\.com)/i;
    const offenders: string[] = [];
    for (const file of walkTs(path.join(root, "src"))) {
      const content = fs.readFileSync(file, "utf8");
      if (forbidden.test(content)) {
        offenders.push(path.relative(root, file));
      }
    }
    expect(offenders).toEqual([]);
  });
});
