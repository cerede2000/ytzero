import { createPortal } from "react-dom";
import { siBilibili, siNiconico, siYoutube } from "simple-icons";
import { useAnchoredPanel } from "../hooks/use-anchored-panel";
import { useInterfaceLocale } from "../hooks/use-interface-locale";
import { getSourceShareTarget, type ShareProvider } from "../lib/share-link";
import { m } from "../paraglide/messages.js";
import { ServiceIcon } from "./service-icon";

type Props = {
  anchorEl: HTMLElement | null;
  sourceUrl: string;
  typetypeUrl: string;
  title: string;
  onShare: (url: string, title: string) => void;
  onClose: () => void;
};

const PROVIDER_ICONS: Record<ShareProvider, { path: string; color: string }> = {
  youtube: { path: siYoutube.path, color: "#FF0000" },
  nicovideo: { path: siNiconico.path, color: "#aaaaaa" },
  bilibili: { path: siBilibili.path, color: "#00A1D6" },
};

function ShareOption({
  icon,
  label,
  name,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  name: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      role="menuitem"
      aria-label={label}
      title={label}
      className="group flex h-9 items-center gap-1.5 rounded-full px-2.5 text-fg transition-colors hover:bg-surface-strong focus-visible:bg-surface-strong focus-visible:outline-none"
    >
      <span className="flex h-7 w-7 items-center justify-center transition-transform group-hover:scale-105">
        {icon}
      </span>
      <span className="text-xs font-medium leading-none">{name}</span>
    </button>
  );
}

export function ShareSheet({ anchorEl, sourceUrl, typetypeUrl, title, onShare, onClose }: Props) {
  const { locale } = useInterfaceLocale();
  const source = getSourceShareTarget(sourceUrl);
  const { panelRef, panelStyle } = useAnchoredPanel(anchorEl, onClose);

  return createPortal(
    <div
      ref={panelRef}
      role="menu"
      aria-orientation="vertical"
      aria-label={m.watch_share({}, { locale })}
      style={panelStyle}
      className="fixed z-50 overflow-hidden rounded-full border border-border-strong bg-surface p-1.5 shadow-2xl [animation:dropdown-fade-in_0.15s_ease-out]"
    >
      <div className="flex items-center gap-2">
        <ShareOption
          icon={<img src="/logo.svg" alt="" className="h-5 w-5" />}
          label={m.watch_share_typetype_link({}, { locale })}
          name="TypeType"
          onClick={() => {
            onClose();
            onShare(typetypeUrl, title);
          }}
        />
        {source && (
          <>
            <span className="h-5 w-px bg-border" aria-hidden="true" />
            <ShareOption
              icon={
                <ServiceIcon
                  path={PROVIDER_ICONS[source.provider].path}
                  color={PROVIDER_ICONS[source.provider].color}
                  label={source.label}
                />
              }
              label={m.watch_share_source_link({ provider: source.label }, { locale })}
              name={source.label}
              onClick={() => {
                onClose();
                onShare(source.url, title);
              }}
            />
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
