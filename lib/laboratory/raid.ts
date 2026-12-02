export const raidLevels = {
  "0": { minimum: 2, failure: "La falla de cualquier disco compromete el arreglo." },
  "1": {
    minimum: 2,
    failure: "El arreglo conserva datos mientras siga disponible una copia completa."
  },
  "5": { minimum: 3, failure: "La paridad permite tolerar la falla de un disco." },
  "6": {
    minimum: 4,
    failure: "La doble paridad permite tolerar la falla de hasta dos discos."
  },
  "10": {
    minimum: 4,
    failure:
      "Tolera un fallo por par. Perder ambos discos de un mismo par compromete el arreglo."
  }
} as const;

export type RaidLevel = keyof typeof raidLevels;
export const toTebibytes = (terabytes: number) => (terabytes * 10 ** 12) / 2 ** 40;

export function calculateRaidCapacity(
  level: RaidLevel,
  disks: number,
  capacityTb: number
) {
  if (!Number.isInteger(disks) || disks < raidLevels[level].minimum || disks > 64)
    return null;
  if (!Number.isFinite(capacityTb) || capacityTb <= 0 || capacityTb > 512) return null;
  if (level === "10" && disks % 2 !== 0) return null;

  const usefulDisks = {
    "0": disks,
    "1": 1,
    "5": disks - 1,
    "6": disks - 2,
    "10": disks / 2
  }[level];
  return {
    rawTb: disks * capacityTb,
    usableTb: usefulDisks * capacityTb,
    redundancyTb: (disks - usefulDisks) * capacityTb
  };
}
