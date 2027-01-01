const CARD_KEYS = Array.from({ length: 6 }, (_, index) => `continue-skeleton-${index}`);

export function ContinueWatchingSkeleton() {
  return (
    <div className="mt-2 flex animate-pulse flex-col gap-3 sm:mt-3" aria-hidden="true">
      <div className="mx-1 h-4 w-36 rounded bg-fg/10" />
      <div className="flex gap-3 overflow-hidden pb-3">
        {CARD_KEYS.map((key) => (
          <div key={key} className="w-56 flex-shrink-0">
            <div className="aspect-video rounded-lg bg-fg/10" />
            <div className="mt-2 h-[38px] py-0.5">
              <div className="h-3.5 w-full rounded bg-fg/10" />
              <div className="mt-1.5 h-3.5 w-2/3 rounded bg-fg/10" />
            </div>
            <div className="mt-2 flex h-8 items-center gap-2">
              <div className="size-7 rounded-full bg-fg/10" />
              <div className="h-3 w-24 rounded bg-fg/10" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
