const ACTION_KEYS = ["a", "b", "c", "d", "e"];

export function ShortsSkeleton() {
  return (
    <section className="shorts-viewport" aria-busy="true">
      <div className="shorts-stage">
        <div className="shorts-slide-content animate-pulse">
          <div className="shorts-frame shorts-frame-empty">
            <div className="absolute inset-x-4 bottom-8 space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="size-9 rounded-full bg-fg/10" />
                <div className="h-3.5 w-28 rounded bg-fg/10" />
              </div>
              <div className="h-3.5 w-3/4 rounded bg-fg/10" />
            </div>
          </div>
          <div className="shorts-actions">
            {ACTION_KEYS.map((key) => (
              <div key={key} className="shorts-action">
                <div className="shorts-action-icon" />
                <div className="h-2.5 w-8 rounded bg-fg/10" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
