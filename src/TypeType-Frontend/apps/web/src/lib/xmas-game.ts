const CONFIGURED = import.meta.env.VITE_XMAS_GAME_URL;

export const XMAS_GAME_URL: string =
  typeof CONFIGURED === "string" && CONFIGURED.length > 0 ? CONFIGURED : "/xmas/play/index.html";
