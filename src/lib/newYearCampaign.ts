export const NEW_YEAR_SEEN_STORAGE_KEY = "codex-desktop-new-year-seen";

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface NewYearCampaign {
  id: string;
  startYear: number;
  targetYear: number;
}

export function getNewYearCampaign(now: Date): NewYearCampaign | null {
  const year = now.getFullYear();
  const month = now.getMonth();
  const day = now.getDate();

  let startYear: number | null = null;
  if (month === 11 && day === 31) {
    startYear = year;
  } else if (month === 0 && day <= 4) {
    startYear = year - 1;
  }

  if (startYear === null) {
    return null;
  }
  const start = new Date(startYear, 11, 31, 0, 0, 0, 0);
  const endExclusive = new Date(startYear + 1, 0, 5, 0, 0, 0, 0);
  if (now < start || now >= endExclusive) {
    return null;
  }

  return {
    id: `${startYear}-new-year`,
    startYear,
    targetYear: startYear + 1,
  };
}

export function getPendingNewYearCampaign(
  now: Date,
  storage: KeyValueStorage,
): NewYearCampaign | null {
  const campaign = getNewYearCampaign(now);
  if (!campaign) {
    return null;
  }
  try {
    return storage.getItem(NEW_YEAR_SEEN_STORAGE_KEY) === campaign.id
      ? null
      : campaign;
  } catch {
    return campaign;
  }
}

export function markNewYearCampaignSeen(
  campaign: NewYearCampaign,
  storage: KeyValueStorage,
): void {
  try {
    storage.setItem(NEW_YEAR_SEEN_STORAGE_KEY, campaign.id);
  } catch {
    // A greeting should never block the app when local storage is unavailable.
  }
}
