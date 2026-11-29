import { describe, expect, it } from "vitest";
import { resolveSubscriptionReminder } from "@/lib/subscriptionReminders";

describe("1-year personalized supplier subscription reminders", () => {
  const endDate = new Date("2026-06-15T00:00:00Z");

  it("triggers preventive reminders at J-7, J-3, and J-1", () => {
    const j7 = resolveSubscriptionReminder({
      now: new Date("2026-06-08T10:00:00Z"),
      endDate,
      supplierName: "Marc",
      shopName: "Boutique Kivu",
    });
    expect(j7?.stage).toBe("PRE_7D");
    expect(j7?.shouldSuspend).toBe(false);
    expect(j7?.smsText).toContain("Boutique Kivu");

    const j3 = resolveSubscriptionReminder({
      now: new Date("2026-06-12T10:00:00Z"),
      endDate,
      supplierName: "Marc",
      shopName: "Boutique Kivu",
    });
    expect(j3?.stage).toBe("PRE_3D");

    const j1 = resolveSubscriptionReminder({
      now: new Date("2026-06-14T10:00:00Z"),
      endDate,
      supplierName: "Marc",
      shopName: "Boutique Kivu",
    });
    expect(j1?.stage).toBe("PRE_1D");
  });

  it("triggers suspension at J0 and follow-up at J+1", () => {
    const j0 = resolveSubscriptionReminder({
      now: new Date("2026-06-15T08:00:00Z"),
      endDate,
      supplierName: "Marc",
      shopName: "Boutique Kivu",
    });
    expect(j0?.stage).toBe("EXPIRED_D0");
    expect(j0?.shouldSuspend).toBe(true);

    const jPlus1 = resolveSubscriptionReminder({
      now: new Date("2026-06-16T08:00:00Z"),
      endDate,
      supplierName: "Marc",
      shopName: "Boutique Kivu",
    });
    expect(jPlus1?.stage).toBe("POST_1D");
    expect(jPlus1?.smsText).toContain("depuis hier");
  });

  it("triggers personalized monthly reminders from Month 1 through Month 12 (full year)", () => {
    const m1 = resolveSubscriptionReminder({
      now: new Date("2026-07-15T08:00:00Z"), // +30 days
      endDate,
      supplierName: "Marc",
      shopName: "Boutique Kivu",
    });
    expect(m1?.stage).toBe("POST_M1");
    expect(m1?.inAppMessage).toContain("1 mois");

    const m6 = resolveSubscriptionReminder({
      now: new Date("2026-12-12T08:00:00Z"), // +180 days
      endDate,
      supplierName: "Marc",
      shopName: "Boutique Kivu",
    });
    expect(m6?.stage).toBe("POST_M6");
    expect(m6?.inAppMessage).toContain("6 mois");

    const m12 = resolveSubscriptionReminder({
      now: new Date("2027-06-10T08:00:00Z"), // +360 days
      endDate,
      supplierName: "Marc",
      shopName: "Boutique Kivu",
    });
    expect(m12?.stage).toBe("POST_M12");
    expect(m12?.subject).toContain("1 an");
  });

  it("prevents duplicate reminders using cycleKey", () => {
    const alreadySent = resolveSubscriptionReminder({
      now: new Date("2026-06-16T14:00:00Z"),
      endDate,
      supplierName: "Marc",
      shopName: "Boutique Kivu",
      sentKeys: { "2026-06-15_POST_1D": "2026-06-16T08:00:00Z" },
    });
    expect(alreadySent).toBeNull();
  });

  it("handles cron resilience window, 1-year cap, invalid dates, and XSS escaping", () => {
    // Tolérance 3 jours si le cron a sauté J+30 (J+32 déclenche encore POST_M1)
    const tolerantM1 = resolveSubscriptionReminder({
      now: new Date("2026-07-17T08:00:00Z"), // +32 jours
      endDate,
      supplierName: "Marc",
      shopName: "<script>alert(1)</script>",
    });
    expect(tolerantM1?.stage).toBe("POST_M1");
    expect(tolerantM1?.emailHtml).not.toContain("<script>");
    expect(tolerantM1?.emailHtml).toContain("&lt;script&gt;");

    // Hors fenêtre de tolérance (+35 jours -> null)
    const outsideWindow = resolveSubscriptionReminder({
      now: new Date("2026-07-20T08:00:00Z"),
      endDate,
      supplierName: "Marc",
      shopName: "Boutique Kivu",
    });
    expect(outsideWindow).toBeNull();

    // Arrêt propre après 1 an (+370 jours -> null, pas de spam infini)
    const afterOneYear = resolveSubscriptionReminder({
      now: new Date("2027-06-20T08:00:00Z"),
      endDate,
      supplierName: "Marc",
      shopName: "Boutique Kivu",
    });
    expect(afterOneYear).toBeNull();

    // Date invalide -> null sans crash
    const invalid = resolveSubscriptionReminder({
      now: new Date("2026-06-15T08:00:00Z"),
      endDate: new Date("invalid"),
      supplierName: "Marc",
      shopName: "Boutique Kivu",
    });
    expect(invalid).toBeNull();
  });
});
