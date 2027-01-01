import { useEffect, useState } from "react";
import { m } from "../paraglide/messages.js";

const LINE_AFTER_MS = 3_000;
const LONG_AFTER_MS = 60_000;

type Stage = "quiet" | "repairing" | "long";

export function useYoutubeRepairLine(waiting: boolean): string | null {
  const [stage, setStage] = useState<Stage>("quiet");
  useEffect(() => {
    if (!waiting) return;
    const line = setTimeout(() => setStage("repairing"), LINE_AFTER_MS);
    const long = setTimeout(() => setStage("long"), LONG_AFTER_MS);
    return () => {
      clearTimeout(line);
      clearTimeout(long);
      setStage("quiet");
    };
  }, [waiting]);
  if (stage === "quiet") return null;
  return stage === "long" ? m.player_youtube_repairing_long() : m.player_youtube_repairing();
}
