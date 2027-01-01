import type { Sfx } from "./audio";
import type { CrossingPlan, FallingSanta, SleighPose } from "./flight";
import { createGarland, type Garland } from "./garland";
import { buildMosaic, type MosaicBlock, seededRandom } from "./mosaic";
import { createSnowfall, type Snowfall } from "./snow";

type Phase = "hunt" | "freeze" | "fall" | "mosaic" | "dark" | "closing" | "done";

type Dust = { x: number; y: number; vx: number; vy: number; age: number; kind: number };

type Crossing = { plan: CrossingPlan; startAt: number };

type ShowHooks = {
  sfx: Sfx;
  onShot: () => void;
  onDark: () => void;
  onClosed: () => void;
};

export type Show = {
  width: number;
  height: number;
  scale: number;
  navBottom: number;
  reduced: boolean;
  hooks: ShowHooks;
  random: () => number;
  time: number;
  carry: number;
  phase: Phase;
  garlands: Garland[];
  snow: Snowfall;
  cursor: { x: number; y: number; lastX: number; lastY: number; inside: boolean };
  muzzleAt: number;
  shakeUntil: number;
  crossing: Crossing | null;
  crossingIndex: number;
  nextCrossAt: number;
  letters: { at: number; fromLeft: boolean } | null;
  laugh: { at: number; corner: number } | null;
  misses: number;
  hitAt: number;
  hitPose: SleighPose | null;
  freezeEnd: number;
  santa: FallingSanta | null;
  empty: Crossing | null;
  dust: Dust[];
  dustAt: number;
  mosaic: MosaicBlock[];
  mosaicAt: number;
  mosaicLength: number;
  closeAt: number;
  darkNotified: boolean;
  gunReady: boolean;
};

export type ShowInit = {
  width: number;
  height: number;
  scale: number;
  navBottom: number;
  reduced: boolean;
  hooks: ShowHooks;
};

const GARLAND_ROPES = [
  { from: 0.03, to: 0.42, length: 1.36, delay: 0, hue: 0, top: -3 },
  { from: 0.58, to: 0.97, length: 1.34, delay: 0.3, hue: 2, top: -6 },
  { from: 0.3, to: 0.7, length: 1.3, delay: 0.62, hue: 4, top: -2 },
] as const;

export function createShow(init: ShowInit): Show {
  const random = seededRandom(Math.floor(Math.random() * 4294967295));
  const garlands = GARLAND_ROPES.map((spec) => {
    const span = (spec.to - spec.from) * init.width;
    return createGarland(
      {
        ax: spec.from * init.width,
        ay: spec.top,
        bx: spec.to * init.width,
        by: spec.top + 3,
        length: span * spec.length,
        count: 24,
      },
      spec.delay,
      spec.hue,
    );
  });
  return {
    ...init,
    random,
    time: 0,
    carry: 0,
    phase: "hunt",
    garlands,
    snow: createSnowfall(init.width, init.height, init.navBottom, random),
    cursor: {
      x: init.width / 2,
      y: init.height / 2,
      lastX: init.width / 2,
      lastY: init.height / 2,
      inside: false,
    },
    muzzleAt: -10,
    shakeUntil: -1,
    crossing: null,
    crossingIndex: 0,
    nextCrossAt: 2.6,
    letters: null,
    laugh: null,
    misses: 0,
    hitAt: -1,
    hitPose: null,
    freezeEnd: -1,
    santa: null,
    empty: null,
    dust: [],
    dustAt: 0,
    mosaic: buildMosaic(init.width, init.height, init.scale, random),
    mosaicAt: Number.POSITIVE_INFINITY,
    mosaicLength: 1.2,
    closeAt: -1,
    darkNotified: false,
    gunReady: false,
  };
}
