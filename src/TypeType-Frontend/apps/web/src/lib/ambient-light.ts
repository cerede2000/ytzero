export type AmbientTuning = {
  spread: number;
  blur: number;
  brightness: number;
  opacity: number;
  // The faint light over the whole page and the glass that lets it through.
  wash: boolean;
};

type AmbientSettings = {
  ambientLightSpread: number;
  ambientLightBlur: number;
  ambientLightBrightness: number;
  ambientLightSubtle: boolean;
};

const SUBTLE_SPREAD = 17;
const SUBTLE_BLUR = 22;
// Above this, the gray text under the player gets hard to read on a bright picture.
const SUBTLE_OPACITY = 0.6;

export function ambientTuning(settings: AmbientSettings): AmbientTuning {
  const subtle = settings.ambientLightSubtle;
  return {
    spread: subtle ? SUBTLE_SPREAD : settings.ambientLightSpread,
    blur: subtle ? SUBTLE_BLUR : settings.ambientLightBlur,
    brightness: settings.ambientLightBrightness,
    opacity: subtle ? SUBTLE_OPACITY : 1,
    wash: !subtle,
  };
}

// The projector scales, spread fade and blur size follow Ambient light for YouTube by Wessel
// Kroos (MIT, github.com/WesselKroos/youtube-ambilight) with its default edge, fade start and
// fade curve.
const EDGE = 0.12;
const FADE_START = 0.15;
const FADE_EASING = 16 / (35 * 0.64);
const FADE_STEPS = 12;

export function ambientScales(spread: number): number[] {
  const levels = Math.max(1, Math.round(spread / 100 / EDGE));
  const scales: number[] = [];
  for (let level = levels; level >= 0; level -= 1) scales.push(1 + EDGE * level);
  return scales;
}

export function ambientBlurPx(blur: number, videoHeight: number): number {
  return blur * 1.275 * (videoHeight / 512);
}

// Opacity kept at each step from the video edge (0) to the outer edge of the light (1): full
// light over the first part of the edge, then the spread fade curve down to nothing.
export function ambientFadeStops(): Array<{ at: number; alpha: number }> {
  const stops = [
    { at: 0, alpha: 1 },
    { at: FADE_START, alpha: 1 },
  ];
  for (let step = 1; step <= FADE_STEPS; step += 1) {
    const progress = step / FADE_STEPS;
    stops.push({
      at: FADE_START + (1 - FADE_START) * progress,
      alpha: 1 - progress ** FADE_EASING,
    });
  }
  return stops;
}

// Positions along one axis, from the outer edge before the player to the outer edge after it.
// Float rounding can land a hair past 1, which addColorStop rejects.
export function ambientFadeGradientStops(
  size: number,
  edge: number,
): Array<{ offset: number; alpha: number }> {
  const total = size + edge * 2;
  if (!(total > 0)) return [];
  const clamp = (value: number) => Math.min(1, Math.max(0, value));
  return ambientFadeStops().flatMap((stop) => [
    { offset: clamp((edge - edge * stop.at) / total), alpha: stop.alpha },
    { offset: clamp((edge + size + edge * stop.at) / total), alpha: stop.alpha },
  ]);
}
