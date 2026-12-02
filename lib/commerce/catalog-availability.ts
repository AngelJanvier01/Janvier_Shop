export const availabilityLabels = {
  ready: "Con existencias",
  special: "Bajo pedido",
  soldout: "Sin existencias",
  unknown: "Por confirmar"
} as const;

export type CatalogAvailability = keyof typeof availabilityLabels;

export function catalogAvailability(product: {
  specialOrder: boolean;
  stockTotal: number | null;
}): CatalogAvailability {
  if ((product.stockTotal ?? 0) > 0) return "ready";
  if (product.specialOrder) return "special";
  return product.stockTotal === null ? "unknown" : "soldout";
}

export function normalizeCatalogAvailability(value: unknown): CatalogAvailability | "" {
  return typeof value === "string" && Object.hasOwn(availabilityLabels, value)
    ? (value as CatalogAvailability)
    : "";
}

export function upperAvailability(product: Parameters<typeof catalogAvailability>[0]) {
  return availabilityLabels[catalogAvailability(product)].toLocaleUpperCase("es-MX");
}
