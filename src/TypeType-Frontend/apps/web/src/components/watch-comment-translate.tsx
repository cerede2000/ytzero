import type { CommentTranslation } from "../hooks/use-comment-translation";
import { useInterfaceLocale } from "../hooks/use-interface-locale";
import { m } from "../paraglide/messages.js";

type Props = {
  translation: CommentTranslation;
};

export function WatchCommentTranslate({ translation }: Props) {
  const { locale } = useInterfaceLocale();
  if (!translation.available) return null;
  if (translation.state === "same") {
    return (
      <span role="status" className="text-fg-soft">
        {m.watch_comment_translate_same({}, { locale })}
      </span>
    );
  }

  const label = {
    original: m.watch_comment_translate,
    loading: m.watch_comment_translating,
    translated: m.watch_comment_see_original,
    failed: m.watch_comment_translate_retry,
  }[translation.state];

  return (
    <button
      type="button"
      onClick={translation.toggle}
      disabled={translation.state === "loading"}
      className="w-fit text-left text-fg-muted hover:text-fg disabled:opacity-60"
    >
      <span aria-live="polite">{label({}, { locale })}</span>
    </button>
  );
}
