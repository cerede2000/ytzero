import { detectProvider } from "./provider";

const MARKUP = /<[^>]*>|&[#\w]+;|https?:\/\/\S+/g;

// YouTube only translates its own comments, and one made of emojis or of a timestamp has nothing to translate.
export function canTranslateComment(text: string, videoUrl: string): boolean {
  return detectProvider(videoUrl) === "youtube" && /\p{L}/u.test(text.replace(MARKUP, ""));
}
