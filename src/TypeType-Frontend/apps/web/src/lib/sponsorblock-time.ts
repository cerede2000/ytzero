/** 83450 -> "1:23.45", the way the fields show and read it. */
export function formatSegmentTime(ms: number): string {
  const hundredths = Math.max(0, Math.round(ms / 10));
  const fraction = hundredths % 100;
  const total = Math.floor(hundredths / 100);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const two = (value: number) => String(value).padStart(2, "0");
  const clock = hours > 0 ? `${hours}:${two(minutes)}` : String(minutes);
  return `${clock}:${two(total % 60)}${fraction ? `.${two(fraction)}` : ""}`;
}

/** Reads "83.4", "1:23,4" or "1:02:03"; null when it is not a time. */
export function parseSegmentTime(text: string): number | null {
  const parts = text.trim().replace(",", ".").split(":");
  if (parts.length > 3 || !/^\d+(\.\d+)?$/.test(parts[parts.length - 1] ?? "")) return null;
  if (!parts.slice(0, -1).every((part) => /^\d+$/.test(part))) return null;
  if (parts.length > 1 && parts.slice(1).some((part) => Number(part) >= 60)) return null;
  return Math.round(parts.reduce((total, part) => total * 60 + Number(part), 0) * 1000);
}
