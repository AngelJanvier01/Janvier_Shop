import { expect, it } from "vitest";
import {
  allowsSeasonalDecoration,
  isSeasonActive,
  seasonalConfig
} from "@/lib/seasonal/config";

it("is off by default and uses inclusive Mexico City season dates across years", () => {
  const auto = { ...seasonalConfig, mode: "AUTO" } as const;
  expect(isSeasonActive(seasonalConfig, new Date("2026-12-20"))).toBe(false);
  expect(isSeasonActive(auto, new Date("2026-12-01T05:59Z"))).toBe(false);
  expect(isSeasonActive(auto, new Date("2026-12-01T06:00Z"))).toBe(true);
  expect(isSeasonActive(auto, new Date("2027-01-07T05:59Z"))).toBe(true);
  expect(isSeasonActive(auto, new Date("2027-01-07T06:00Z"))).toBe(false);
});

it("decorates only explicitly approved public pages", () => {
  expect(allowsSeasonalDecoration("/")).toBe(true);
  expect(allowsSeasonalDecoration("/laboratorio/herramientas/raid")).toBe(true);
  for (const path of [
    "/admin",
    "/suministro/registro",
    "/suministro/carrito",
    "/cuenta/pagos",
    "/propuesta/demo",
    "/api/customer-documents"
  ]) {
    expect(allowsSeasonalDecoration(path)).toBe(false);
  }
});
