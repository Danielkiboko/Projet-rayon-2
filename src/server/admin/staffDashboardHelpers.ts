import { isProtectedSuperAdminEmail } from "@/server/guards";
import { ADMIN_ROLES } from "@/lib/serverAuth";

export type RangeDays = 7 | 30 | 90;

export interface TeamGoals {
  monthlyRevenueTargetUSD: number;
  deliveryRateTargetPct: number;
  supportResolutionTargetPct: number;
  catalogueApprovalTargetPct: number;
  monthlyNewSignupsTarget: number;
}

export const DEFAULT_TEAM_GOALS: TeamGoals = {
  monthlyRevenueTargetUSD: 1500,
  deliveryRateTargetPct: 95,
  supportResolutionTargetPct: 90,
  catalogueApprovalTargetPct: 90,
  monthlyNewSignupsTarget: 50,
};

export interface TimeBucket {
  startMs: number;
  endMs: number;
  name: string;
  total: number;
}

export function isStaffOrAdminDoc(data: Record<string, unknown> | null | undefined): boolean {
  if (!data) return false;
  if (data.isInternalStaff === true || data.accountType === "STAFF") return true;
  const email = String(data.email || "").toLowerCase().trim();
  if (isProtectedSuperAdminEmail(email)) return true;
  const role = String(data.role || "").toUpperCase().trim();
  return (
    ADMIN_ROLES.includes(role) ||
    role.includes("ADMIN") ||
    role.includes("FONCTIONNAIRE") ||
    role.includes("RESPONSABLE_") ||
    role.includes("GESTIONNAIRE_") ||
    role === "SUPPORT_CLIENT"
  );
}

export function toDateObj(raw: unknown): Date | null {
  if (!raw) return null;
  if (typeof raw === "object" && raw !== null) {
    const rec = raw as { toDate?: () => Date; seconds?: number; _seconds?: number };
    if (typeof rec.toDate === "function") return rec.toDate();
    if (typeof rec.seconds === "number") return new Date(rec.seconds * 1000);
    if (typeof rec._seconds === "number") return new Date(rec._seconds * 1000);
  }
  if (typeof raw === "number") return new Date(raw);
  if (typeof raw === "string" || raw instanceof Date) {
    const d = new Date(raw);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

export function buildTimeBuckets(rangeDays: RangeDays): TimeBucket[] {
  const now = new Date();
  const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  const buckets: TimeBucket[] = [];

  if (rangeDays === 90) {
    const weeks = 13;
    for (let i = weeks - 1; i >= 0; i--) {
      const end = new Date(endOfToday.getTime() - i * 7 * 86400000);
      const start = new Date(end.getTime() - 7 * 86400000 + 1);
      const label = start.toLocaleDateString("fr-FR", { day: "2-digit", month: "short" });
      buckets.push({
        startMs: start.getTime(),
        endMs: end.getTime(),
        name: label,
        total: 0,
      });
    }
    return buckets;
  }

  for (let i = rangeDays - 1; i >= 0; i--) {
    const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i, 0, 0, 0, 0);
    const dayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i, 23, 59, 59, 999);
    const label = dayStart.toLocaleDateString("fr-FR", { day: "2-digit", month: "short" });
    buckets.push({
      startMs: dayStart.getTime(),
      endMs: dayEnd.getTime(),
      name: label,
      total: 0,
    });
  }
  return buckets;
}

export function addToBucket(buckets: TimeBucket[], timestampMs: number, value: number): void {
  for (let i = buckets.length - 1; i >= 0; i--) {
    if (timestampMs >= buckets[i].startMs && timestampMs <= buckets[i].endMs) {
      buckets[i].total += value;
      return;
    }
  }
}

export function computeTrend(current: number, previous: number) {
  if (previous <= 0 && current <= 0) {
    return { current, previous, deltaPct: 0, direction: "flat" as const };
  }
  if (previous <= 0 && current > 0) {
    return { current, previous, deltaPct: 100, direction: "up" as const };
  }
  const raw = Math.round(((current - previous) / previous) * 100);
  return {
    current,
    previous,
    deltaPct: raw,
    direction: raw > 0 ? ("up" as const) : raw < 0 ? ("down" as const) : ("flat" as const),
  };
}

export function classifyRayon(
  item: { category?: unknown; rayon?: unknown } | null | undefined
): "saveurs" | "mode" | "connect" | "immo" {
  const cat = String(item?.category || "").toLowerCase();
  const ray = String(item?.rayon || "").toLowerCase();
  const combined = `${cat} ${ray}`;
  if (
    combined.includes("saveur") ||
    combined.includes("resto") ||
    combined.includes("plat") ||
    combined.includes("food") ||
    combined.includes("cuisine")
  ) {
    return "saveurs";
  }
  if (
    combined.includes("mode") ||
    combined.includes("vetement") ||
    combined.includes("vêtement") ||
    combined.includes("chaussure") ||
    combined.includes("habit")
  ) {
    return "mode";
  }
  if (
    combined.includes("immo") ||
    combined.includes("hotel") ||
    combined.includes("maison") ||
    combined.includes("appart")
  ) {
    return "immo";
  }
  return "connect";
}
