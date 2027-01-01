import { useMemo, useState } from "react";
import { m } from "../paraglide/messages.js";
import { DownloadChoiceRow } from "./download-choice-row";
import { buildChoices, pickAuto, secondsAt } from "./download-choices";
import { DownloadModeButton } from "./download-mode-button";
import { DownloadOptionButton } from "./download-option-button";
import type { DownloadMode, DownloadOption } from "./download-options";

export const AUTO_CHOICE = "auto";

type Props = {
  mode: DownloadMode;
  options: DownloadOption[];
  speed: number | null;
  selectedId: string;
  onSelect: (id: string) => void;
  onMode: (next: DownloadMode) => void;
};

export function resolveChoice(
  options: DownloadOption[],
  mode: DownloadMode,
  selectedId: string,
  speed: number | null,
) {
  if (selectedId === AUTO_CHOICE) return pickAuto(buildChoices(options, mode), speed)?.option;
  return options.find((option) => option.id === selectedId);
}

export function DownloadSheetPicker({ mode, options, speed, selectedId, onSelect, onMode }: Props) {
  const [showAllFormats, setShowAllFormats] = useState(false);
  const choices = useMemo(() => buildChoices(options, mode), [options, mode]);
  const auto = mode === "video" ? pickAuto(choices, speed) : undefined;
  const modeOptions = options.filter((option) => option.mode === mode);

  return (
    <>
      <div className="mb-3 grid grid-cols-2 gap-1 rounded-xl bg-surface p-1">
        <DownloadModeButton
          active={mode === "video"}
          onClick={() => onMode("video")}
          label={m.settings_video_label()}
          mode="video"
        />
        <DownloadModeButton
          active={mode === "audio"}
          onClick={() => onMode("audio")}
          label={m.ui_audio()}
          mode="audio"
        />
      </div>
      <fieldset className="max-h-[46svh] space-y-1.5 overflow-y-auto overscroll-y-contain pr-0.5 [scrollbar-width:thin]">
        <legend className="sr-only">{m.watch_download()}</legend>
        {!showAllFormats && auto && (
          <DownloadChoiceRow
            auto
            title={m.ui_auto()}
            detail={`${auto.title} · ${m.ui_download_auto_detail()}`}
            bytes={auto.bytes}
            estimated={auto.estimated}
            seconds={secondsAt(auto.bytes, speed)}
            selected={selectedId === AUTO_CHOICE}
            onSelect={() => onSelect(AUTO_CHOICE)}
          />
        )}
        {!showAllFormats &&
          choices.map((choice) => (
            <DownloadChoiceRow
              key={choice.id}
              title={choice.title}
              detail={choice.detail}
              bytes={choice.bytes}
              estimated={choice.estimated}
              seconds={secondsAt(choice.bytes, speed)}
              selected={selectedId === choice.id}
              onSelect={() => onSelect(choice.id)}
            />
          ))}
        {showAllFormats &&
          modeOptions.map((option, index) => (
            <DownloadOptionButton
              key={option.id}
              option={option}
              selected={option.id === selectedId}
              onSelect={() => onSelect(option.id)}
              index={index}
              compact
            />
          ))}
      </fieldset>
      {modeOptions.length > choices.length && (
        <button
          type="button"
          onClick={() => setShowAllFormats((open) => !open)}
          className="mt-2 w-full rounded-lg px-2.5 py-1.5 text-xs text-fg-muted transition-colors hover:bg-surface-strong"
        >
          {showAllFormats
            ? m.ui_simple_view()
            : m.ui_all_formats_count({ count: modeOptions.length })}
        </button>
      )}
    </>
  );
}
