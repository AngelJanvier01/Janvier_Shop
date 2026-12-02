import { expect, it } from "vitest";
import {
  calculateRaidCapacity,
  toTebibytes,
  type RaidLevel
} from "@/lib/laboratory/raid";

it.each<[RaidLevel, number]>([
  ["0", 24],
  ["1", 4],
  ["5", 20],
  ["6", 16],
  ["10", 12]
])("calculates RAID %s consistently", (level, usableTb) => {
  expect(calculateRaidCapacity(level, 6, 4)).toEqual({
    rawTb: 24,
    usableTb,
    redundancyTb: 24 - usableTb
  });
});

it("validates per-level minimums and converts decimal to binary units", () => {
  expect(calculateRaidCapacity("0", 1, 4)).toBeNull();
  expect(calculateRaidCapacity("5", 2, 4)).toBeNull();
  expect(calculateRaidCapacity("6", 3, 4)).toBeNull();
  expect(calculateRaidCapacity("10", 5, 4)).toBeNull();
  expect(calculateRaidCapacity("1", 2, Infinity)).toBeNull();
  expect(toTebibytes(1.099511627776)).toBeCloseTo(1, 12);
});
