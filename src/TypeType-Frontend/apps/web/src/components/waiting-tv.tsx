import { useEffect, useState } from "react";
import { TvSnow } from "./tv-snow";

const ZAP_MS = 1_100;

/** The TypeType logo as a working TV: it zaps through the channels, or looks for a signal when there is none. */
export function WaitingTv({
  channels,
  noSignal,
}: {
  channels: { name: string; avatar: string }[];
  noSignal: boolean;
}) {
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setTurn((value) => value + 1), ZAP_MS);
    return () => window.clearInterval(timer);
  }, []);

  const position = channels.length > 0 ? turn % channels.length : 0;
  const channel = noSignal ? undefined : channels[position];
  const next = channels[(position + 1) % Math.max(channels.length, 1)];
  const tilt = noSignal ? ((turn * 47) % 37) - 18 : ((turn * 37) % 9) - 4;
  const turned = noSignal ? 0 : turn * 45;

  return (
    <div className="waiting-tv" aria-hidden="true">
      <div className="waiting-tv-screen">
        {channel && (
          <div key={turn} className="waiting-tv-picture absolute inset-0">
            {channel.avatar ? (
              <img src={channel.avatar} alt="" className="size-full object-cover" />
            ) : (
              <span className="flex size-full items-center justify-center bg-red-500 text-5xl font-bold text-white">
                {channel.name.trim().charAt(0).toUpperCase()}
              </span>
            )}
          </div>
        )}
        {next?.avatar && <link rel="preload" as="image" href={next.avatar} />}
        <TvSnow channel={turn} noSignal={noSignal} />
        {channel && (
          <span className="absolute top-1 right-2 z-10 font-mono text-sm font-bold text-green-400 [text-shadow:0_0_6px_#18a03c]">
            {String(position + 1).padStart(2, "0")}
          </span>
        )}
      </div>
      <svg
        viewBox="0 0 256 256"
        fill="none"
        stroke="#ef4444"
        strokeWidth="13"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path
          className="waiting-tv-antenna"
          style={{ transform: `rotate(${tilt}deg)` }}
          d="M80 24l48 48 48-48"
        />
        <rect x="32" y="72" width="192" height="136" rx="8" />
        <path d="M152 208V72" />
        <Knob y={116} degrees={turned} />
        <Knob y={164} degrees={-45 * Math.floor(turned / 135)} />
      </svg>
    </div>
  );
}

function Knob({ y, degrees }: { y: number; degrees: number }) {
  return (
    <g className="waiting-tv-knob" style={{ transform: `rotate(${degrees}deg)` }}>
      <circle cx="188" cy={y} r="14" fill="#ef4444" stroke="none" />
      <path d={`M188 ${y - 4}v-6`} strokeWidth="5" className="stroke-app" />
    </g>
  );
}
