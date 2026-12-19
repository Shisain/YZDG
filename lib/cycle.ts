const DAY_MS = 24 * 60 * 60 * 1000;
export const CYCLE_DAYS = 30;

export function getExpiresAt(from = new Date()) {
  return new Date(from.getTime() + CYCLE_DAYS * DAY_MS);
}

/**
 * 以 1970-01-01 为起点，每 30 天一个周期。
 * 返回周期开始日 YYYY-MM-DD，便于唯一约束和排查。
 */
export function getCycleId(date = new Date()) {
  const epochDays = Math.floor(date.getTime() / DAY_MS);
  const cycleIndex = Math.floor(epochDays / CYCLE_DAYS);
  const startDays = cycleIndex * CYCLE_DAYS;
  const start = new Date(startDays * DAY_MS);
  return start.toISOString().slice(0, 10);
}