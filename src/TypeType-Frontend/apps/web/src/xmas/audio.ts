import { XMAS_ASSET_BASE } from "./assets";

const SOUND_NAMES = [
  "hohoho",
  "bells",
  "shot",
  "miss",
  "laugh",
  "fall",
  "clink",
  "gun-ready",
] as const;

type SoundName = (typeof SOUND_NAMES)[number];

type PlayOptions = { volume?: number; pan?: number; rate?: number };

export type Sfx = {
  play: (name: SoundName, options?: PlayOptions) => void;
  bells: (on: boolean, pan?: number, volume?: number) => void;
  resume: () => void;
  fadeOut: (seconds: number) => void;
  dispose: () => void;
};

const MASTER_VOLUME = 0.4;

const SILENT: Sfx = {
  play: () => undefined,
  bells: () => undefined,
  resume: () => undefined,
  fadeOut: () => undefined,
  dispose: () => undefined,
};

function extension(): string {
  const probe = document.createElement("audio");
  return probe.canPlayType('audio/webm; codecs="opus"') ? "webm" : "m4a";
}

async function decode(
  ctx: AudioContext,
  name: SoundName,
  ext: string,
): Promise<AudioBuffer | null> {
  try {
    const response = await fetch(`${XMAS_ASSET_BASE}${name}.${ext}`);
    if (!response.ok) return null;
    return await ctx.decodeAudioData(await response.arrayBuffer());
  } catch {
    return null;
  }
}

export async function createSfx(): Promise<Sfx> {
  const Ctor = window.AudioContext;
  if (!Ctor) return SILENT;
  const ctx = new Ctor();
  const master = ctx.createGain();
  master.gain.value = MASTER_VOLUME;
  master.connect(ctx.destination);
  const ext = extension();
  const loaded = await Promise.all(SOUND_NAMES.map((name) => decode(ctx, name, ext)));
  const buffers = new Map<SoundName, AudioBuffer | null>();
  SOUND_NAMES.forEach((name, i) => {
    buffers.set(name, loaded[i] ?? null);
  });
  let loop: { source: AudioBufferSourceNode; gain: GainNode; panner: StereoPannerNode } | null =
    null;

  function route(volume: number, pan: number): { gain: GainNode; panner: StereoPannerNode } {
    const gain = ctx.createGain();
    gain.gain.value = volume;
    const panner = ctx.createStereoPanner();
    panner.pan.value = pan;
    gain.connect(panner);
    panner.connect(master);
    return { gain, panner };
  }

  return {
    play(name, options = {}) {
      const buffer = buffers.get(name);
      if (!buffer) return;
      const { gain } = route(options.volume ?? 1, options.pan ?? 0);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = options.rate ?? 1;
      source.connect(gain);
      source.start();
    },
    bells(on, pan = 0, volume = 0.6) {
      if (!on) {
        if (!loop) return;
        loop.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
        loop.source.stop(ctx.currentTime + 0.6);
        loop = null;
        return;
      }
      const buffer = buffers.get("bells");
      if (!buffer) return;
      if (!loop) {
        const { gain, panner } = route(volume, pan);
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        source.connect(gain);
        source.start();
        loop = { source, gain, panner };
      }
      loop.panner.pan.setTargetAtTime(pan, ctx.currentTime, 0.05);
      loop.gain.gain.setTargetAtTime(volume, ctx.currentTime, 0.08);
    },
    resume() {
      if (ctx.state === "suspended") void ctx.resume();
    },
    fadeOut(seconds) {
      master.gain.setTargetAtTime(0, ctx.currentTime, seconds / 3);
    },
    dispose() {
      loop?.source.stop();
      loop = null;
      void ctx.close();
    },
  };
}
