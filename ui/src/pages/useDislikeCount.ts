import { useEffect, useState } from "react";
import { api } from "../api";

export function useDislikeCount(videoId: string | undefined) {
  const [data, setData] = useState<{ likes: number; dislikes: number; viewCount: number } | null>(null);
  useEffect(() => {
    if (!videoId) return;
    let cancelled = false;
    api.dislikes(videoId).then((d) => { if (!cancelled) setData(d); }).catch(() => {});
    return () => { cancelled = true; };
  }, [videoId]);
  return data;
}
