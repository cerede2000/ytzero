import { useRef, useState } from "react";
import { siFirefoxbrowser, siGooglechrome, siSafari } from "simple-icons";
import { m } from "../paraglide/messages.js";
import { useXmasLock } from "./use-xmas-lock";
import { hasHardwareWebgl } from "./webgl-check";
import { XmasCloseButton } from "./xmas-close-button";
import { XMAS_ACTION, XMAS_PANEL } from "./xmas-panel";

type Props = {
  onContinue: () => void;
  onClose: () => void;
};

type Engine = { name: string; icon: string; where: () => string; help?: string };

const ENGINES: Engine[] = [
  {
    name: "Chrome, Edge, Brave (Chromium)",
    icon: siGooglechrome.path,
    where: () => "chrome://settings/system",
    help: "https://support.google.com/chrome/thread/412501283",
  },
  {
    name: "Firefox (Gecko)",
    icon: siFirefoxbrowser.path,
    where: () => "about:preferences#general",
    help: "https://support.mozilla.org/kb/performance-settings",
  },
  {
    name: "Safari (WebKit)",
    icon: siSafari.path,
    where: m.xmas_graphics_safari,
  },
];

export function XmasGraphicsNotice({ onContinue, onClose }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [accelerated] = useState(hasHardwareWebgl);
  useXmasLock(rootRef, true, onClose);

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="xmas-graphics"
      className="fixed inset-0 z-[100]"
    >
      <div className={XMAS_PANEL}>
        <p id="xmas-graphics" className="pr-12 text-base font-bold">
          {m.xmas_graphics_title()}
        </p>
        <p className="leading-relaxed">{m.xmas_graphics_body()}</p>
        {!accelerated && (
          <p role="alert" className="font-bold text-[#ffd34a]">
            {m.xmas_graphics_off()}
          </p>
        )}
        <ul className="flex flex-col gap-3">
          {ENGINES.map((engine) => (
            <li key={engine.name} className="flex items-center gap-3">
              <svg viewBox="0 0 24 24" className="size-5 shrink-0 fill-current" aria-hidden="true">
                <path d={engine.icon} />
              </svg>
              <span className="min-w-0 flex-1">
                <span className="block font-bold">{engine.name}</span>
                <span className="block text-xs break-words text-[#fff6e0]/70 select-all">
                  {engine.where()}
                </span>
              </span>
              {engine.help && (
                <a
                  href={engine.help}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`${m.xmas_graphics_help()}: ${engine.name}`}
                  className="shrink-0 text-[#ffd34a] underline underline-offset-4 hover:text-[#fff6e0] focus-visible:outline-2 focus-visible:outline-[#ffd34a]"
                >
                  {m.xmas_graphics_help()}
                </a>
              )}
            </li>
          ))}
        </ul>
        <button type="button" onClick={onContinue} className={XMAS_ACTION}>
          {m.xmas_graphics_continue()}
        </button>
        <XmasCloseButton onClose={onClose} placement="panel" />
      </div>
    </div>
  );
}
