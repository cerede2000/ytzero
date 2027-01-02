export type ToolbarButton = "screenshot" | "loop" | "cinema" | "pip" | "subtitles" | "quality";

const STORAGE_KEY = "player-toolbar";
const ALL_BUTTONS: ToolbarButton[] = ["screenshot", "loop", "cinema", "pip", "subtitles", "quality"];

export function loadToolbarPrefs(): Set<ToolbarButton> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return new Set(ALL_BUTTONS);
    const parsed = JSON.parse(raw) as ToolbarButton[];
    return new Set(parsed.filter((b) => ALL_BUTTONS.includes(b)));
  } catch {
    return new Set(ALL_BUTTONS);
  }
}

export function saveToolbarPrefs(visible: Set<ToolbarButton>): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify([...visible]));
}

export const TOOLBAR_BUTTONS = ALL_BUTTONS;
