import { expect, it } from "vitest";
import {
  catalogAvailability,
  normalizeCatalogAvailability
} from "@/lib/commerce/catalog-availability";

it("keeps inventory and supply on request distinct", () => {
  expect(catalogAvailability({ stockTotal: 4, specialOrder: true })).toBe("ready");
  expect(catalogAvailability({ stockTotal: 0, specialOrder: true })).toBe("special");
  expect(catalogAvailability({ stockTotal: null, specialOrder: true })).toBe("special");
  expect(catalogAvailability({ stockTotal: 0, specialOrder: false })).toBe("soldout");
  expect(catalogAvailability({ stockTotal: null, specialOrder: false })).toBe("unknown");
  expect(normalizeCatalogAvailability(["ready", "special"])).toBe("");
  expect(normalizeCatalogAvailability("toString")).toBe("");
});
