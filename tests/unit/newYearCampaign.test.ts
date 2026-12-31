import { describe, expect, it } from "vitest";
import {
  NEW_YEAR_SEEN_STORAGE_KEY,
  getNewYearCampaign,
  getPendingNewYearCampaign,
  markNewYearCampaignSeen,
  type KeyValueStorage,
} from "../../src/lib/newYearCampaign";

function memoryStorage(initial: Record<string, string> = {}): KeyValueStorage {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => {
      values.set(key, value);
    },
  };
}

describe("new year campaign", () => {
  it("is active from December 31 through the end of January 4", () => {
    expect(getNewYearCampaign(new Date(2026, 11, 30, 23, 59, 59, 999))).toBeNull();
    expect(getNewYearCampaign(new Date(2026, 11, 31, 0, 0, 0, 0))).toEqual({
      id: "2026-new-year",
      startYear: 2026,
      targetYear: 2027,
    });
    expect(getNewYearCampaign(new Date(2027, 0, 4, 23, 59, 59, 999))).toEqual({
      id: "2026-new-year",
      startYear: 2026,
      targetYear: 2027,
    });
    expect(getNewYearCampaign(new Date(2027, 0, 5, 0, 0, 0, 0))).toBeNull();
  });

  it("uses the same campaign across New Year's Day and a new one the next year", () => {
    expect(getNewYearCampaign(new Date(2027, 0, 1, 9))).toEqual({
      id: "2026-new-year",
      startYear: 2026,
      targetYear: 2027,
    });
    expect(getNewYearCampaign(new Date(2027, 11, 31, 9))).toEqual({
      id: "2027-new-year",
      startYear: 2027,
      targetYear: 2028,
    });
  });

  it("shows once per campaign and appears again for the following year", () => {
    const storage = memoryStorage();
    const campaign = getPendingNewYearCampaign(
      new Date(2026, 11, 31, 9),
      storage,
    );
    expect(campaign).not.toBeNull();

    markNewYearCampaignSeen(campaign!, storage);
    expect(storage.getItem(NEW_YEAR_SEEN_STORAGE_KEY)).toBe("2026-new-year");
    expect(
      getPendingNewYearCampaign(new Date(2026, 11, 31, 18), storage),
    ).toBeNull();
    expect(
      getPendingNewYearCampaign(new Date(2027, 0, 4, 18), storage),
    ).toBeNull();

    expect(
      getPendingNewYearCampaign(new Date(2027, 11, 31, 9), storage),
    ).toEqual({
      id: "2027-new-year",
      startYear: 2027,
      targetYear: 2028,
    });
  });

  it("still shows the greeting when local storage is unavailable", () => {
    const unavailable: KeyValueStorage = {
      getItem: () => {
        throw new Error("storage blocked");
      },
      setItem: () => {
        throw new Error("storage blocked");
      },
    };
    const campaign = getPendingNewYearCampaign(
      new Date(2026, 11, 31, 9),
      unavailable,
    );
    expect(campaign?.id).toBe("2026-new-year");
    expect(() => markNewYearCampaignSeen(campaign!, unavailable)).not.toThrow();
  });
});
