type GameLocale = "en" | "fr" | "de" | "zh";

export function gameLocale(locale: string): GameLocale {
  const base = locale.toLowerCase().split(/[-_]/)[0];
  if (base === "fr" || base === "de" || base === "zh") return base;
  return "en";
}

export function gameSource(baseUrl: string, locale: string): string {
  const joiner = baseUrl.includes("?") ? "&" : "?";
  return `${baseUrl}${joiner}lang=${gameLocale(locale)}`;
}
