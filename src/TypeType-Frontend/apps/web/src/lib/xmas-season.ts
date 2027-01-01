const LAST_JANUARY_DAY = 6;

export function isXmasSeason(now: Date = new Date()): boolean {
  const month = now.getMonth();
  return month === 11 || (month === 0 && now.getDate() <= LAST_JANUARY_DAY);
}
