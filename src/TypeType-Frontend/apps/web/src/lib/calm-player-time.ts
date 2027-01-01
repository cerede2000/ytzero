type TimeState = { currentTime: number; duration: number };
type AttachContext = {
  get: () => Readonly<Record<string, unknown>>;
  set: (partial: Partial<TimeState>) => void;
};
type Feature = { name?: string; attach?: (context: never) => void };

const BAR_STEPS = 1000;
const LONGEST_STEP_S = 0.25;

export function movesTheBar(from: number, to: number, duration: number): boolean {
  if (to < from) return true;
  const step = duration > 0 ? Math.min(duration / BAR_STEPS, LONGEST_STEP_S) : LONGEST_STEP_S;
  return to - from >= step;
}

// Video.js publishes the time on every frame, and everything that shows it is drawn again sixty times a second, even
// behind hidden controls. Here it only moves once the bar would move by a pixel, or four times a second.
export function withCalmTime<const Features extends readonly Feature[]>(features: Features) {
  return features.map((feature) => {
    if (feature.name !== "time" || !feature.attach) return feature;
    const attach = feature.attach as (context: AttachContext) => void;
    return {
      ...feature,
      attach: (context: AttachContext) =>
        attach({
          ...context,
          set: (partial) => {
            const { currentTime } = partial;
            if (currentTime !== undefined && Object.keys(partial).length === 1) {
              const { currentTime: shown, duration } = context.get() as TimeState;
              if (!movesTheBar(shown, currentTime, duration)) return;
            }
            context.set(partial);
          },
        }),
    };
  }) as unknown as Features;
}
