import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { translateComment } from "../lib/api-comments";
import { canTranslateComment } from "../lib/comment-translation";
import { useInterfaceLocale } from "./use-interface-locale";

export type CommentTranslation = {
  available: boolean;
  text: string;
  state: "original" | "loading" | "translated" | "same" | "failed";
  toggle: () => void;
};

export function useCommentTranslation(text: string, videoUrl: string): CommentTranslation {
  const { locale } = useInterfaceLocale();
  const [wanted, setWanted] = useState(false);
  const { data, isFetching, isError, refetch } = useQuery({
    queryKey: ["comment-translation", locale, text],
    queryFn: () => translateComment(text, locale),
    enabled: wanted,
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  });
  const translated = wanted ? data?.text : undefined;

  const state = () => {
    if (!wanted) return "original";
    if (translated !== undefined) return translated === text ? "same" : "translated";
    return isError && !isFetching ? "failed" : "loading";
  };

  return {
    available: canTranslateComment(text, videoUrl),
    text: translated ?? text,
    state: state(),
    toggle: () => {
      if (isError && wanted) void refetch();
      else setWanted((value) => !value);
    },
  };
}
