import { describe, expect, it } from "vitest";
import {
  generateProductCode,
  getDisplayProductCode,
  isProductCodeQuery,
  normalizeProductCode,
} from "@/lib/productCode";

describe("Product Code (RY-...) generator & lookup helpers", () => {
  it("generates rayon-prefixed short human-friendly codes", () => {
    expect(generateProductCode("connect")).toMatch(/^RY-C\d{5}$/);
    expect(generateProductCode("mode")).toMatch(/^RY-M\d{5}$/);
    expect(generateProductCode("saveurs")).toMatch(/^RY-S\d{5}$/);
    expect(generateProductCode("immo")).toMatch(/^RY-I\d{5}$/);
  });

  it("normalizes user input with #, spaces, or lowercase", () => {
    expect(normalizeProductCode("#ry-c48291")).toBe("RY-C48291");
    expect(normalizeProductCode("  ry c48291 ")).toBe("RY-C48291");
    expect(normalizeProductCode("ryc48291")).toBe("RY-C48291");
  });

  it("detects valid product code queries vs regular text", () => {
    expect(isProductCodeQuery("RY-C48291")).toBe(true);
    expect(isProductCodeQuery("#ry-m12345")).toBe(true);
    expect(isProductCodeQuery("iphone 15 pro")).toBe(false);
  });

  it("provides deterministic fallback display code for legacy products", () => {
    expect(getDisplayProductCode({ id: "abc123xyz", category: "mode" })).toBe("RY-MABC12");
    expect(getDisplayProductCode({ id: "abc123xyz", productCode: "RY-M99887" })).toBe("RY-M99887");
  });
});
