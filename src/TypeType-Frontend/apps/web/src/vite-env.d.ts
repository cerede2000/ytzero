/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL?: string;
  readonly VITE_XMAS_GAME_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
