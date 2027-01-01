export type SettingsSection =
  | "playback"
  | "video"
  | "home"
  | "language"
  | "service"
  | "notifications"
  | "import"
  | "api"
  | "plugins"
  | "privacy"
  | "blocked"
  | "focus"
  | "rss"
  | "about";

const SETTINGS_SECTION_KEY = "typetype-settings-section";

export function isSettingsSection(value: unknown): value is SettingsSection {
  return (
    value === "playback" ||
    value === "video" ||
    value === "home" ||
    value === "language" ||
    value === "service" ||
    value === "notifications" ||
    value === "import" ||
    value === "api" ||
    value === "plugins" ||
    value === "privacy" ||
    value === "blocked" ||
    value === "focus" ||
    value === "rss" ||
    value === "about"
  );
}

export function getStoredSettingsSection(): SettingsSection {
  if (typeof window === "undefined") return "playback";
  const stored = window.localStorage.getItem(SETTINGS_SECTION_KEY);
  return isSettingsSection(stored) ? stored : "playback";
}

export function rememberSettingsSection(section: SettingsSection) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(SETTINGS_SECTION_KEY, section);
}
