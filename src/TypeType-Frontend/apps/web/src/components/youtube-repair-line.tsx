type Props = {
  text: string | null;
};

// The live region is there before the text, or screen readers would miss the first line. Narrow players, phones and
// Shorts, have their controls and title at the bottom, so the line goes to the top.
export function YoutubeRepairLine({ text }: Props) {
  return (
    <div role="status" className="@container pointer-events-none absolute inset-0 z-50">
      {text && (
        <p
          key={text}
          className="youtube-repair-line absolute inset-x-3 top-[10%] mx-auto w-fit max-w-136 text-balance rounded-2xl bg-black/75 px-3 py-1.5 text-center text-white text-xs @lg:top-auto @lg:bottom-[14%] @lg:px-4 @lg:py-2 @lg:text-sm"
        >
          {text}
        </p>
      )}
    </div>
  );
}
