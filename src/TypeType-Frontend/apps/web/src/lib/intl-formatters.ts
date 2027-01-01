// Building an Intl formatter costs far more than using it, and a page of cards needs the same one dozens of times.
const relative = new Map<string, Intl.RelativeTimeFormat>();
const days = new Map<string, Intl.DateTimeFormat>();

export function relativeTimeFormatter(locale: string): Intl.RelativeTimeFormat {
  const known = relative.get(locale);
  if (known) return known;
  const formatter = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  relative.set(locale, formatter);
  return formatter;
}

export function shortDateFormatter(locale: string | undefined): Intl.DateTimeFormat {
  const key = locale ?? "";
  const known = days.get(key);
  if (known) return known;
  const formatter = new Intl.DateTimeFormat(locale, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
  days.set(key, formatter);
  return formatter;
}
