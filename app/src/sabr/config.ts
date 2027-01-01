import { join } from "node:path";

export type SabrConfig = {
  requested: boolean;
  home: string;
  engineBinary: string;
  enginePort: number;
  tokenPort: number;
};

function port(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 && parsed < 65536 ? parsed : fallback;
}

export function sabrConfig(env: Record<string, string | undefined>): SabrConfig {
  const home = env.SABR_HOME || "/opt/ytzero/sabr";
  return {
    requested: env.SABR_ENABLED === "1",
    home,
    engineBinary: join(home, "sabr-engine"),
    enginePort: port(env.SABR_ENGINE_PORT, 8091),
    tokenPort: port(env.TOKEN_PORT, 8081),
  };
}
