import { ServiceOptionIcon } from "../components/service-option-icon";
import { useServiceOptions } from "../hooks/use-service-options";
import { useSettings } from "../hooks/use-settings";
import { m } from "../paraglide/messages.js";

const SECTION_LABEL = "text-xs font-medium text-fg-soft uppercase tracking-wider px-1";
const GROUP = "divide-y divide-border border-y border-border";

function RadioDot({ selected }: { selected: boolean }) {
  return (
    <span
      className={`w-4 h-4 rounded-full border flex-shrink-0 flex items-center justify-center transition-colors ${
        selected ? "border-fg bg-fg" : "border-border-strong"
      }`}
    >
      {selected && <span className="w-2 h-2 rounded-full bg-surface" />}
    </span>
  );
}

export function SettingsService() {
  const { settings, update } = useSettings();
  const services = useServiceOptions();

  return (
    <section className="flex flex-col gap-3">
      <p className={SECTION_LABEL}>{m.ui_default_service()}</p>
      <div className={GROUP}>
        {services.map((svc) => (
          <button
            key={svc.id}
            type="button"
            onClick={() => update.mutate({ defaultService: svc.id })}
            className={`flex w-full min-w-0 flex-wrap items-center gap-3 py-3.5 text-left transition-colors ${
              settings.defaultService === svc.id ? "text-fg" : "text-fg-muted hover:text-fg"
            }`}
          >
            <ServiceOptionIcon option={svc} />
            <span className="typetype-adaptive-label min-w-0 flex-1 text-sm leading-tight text-fg">
              {svc.label}
            </span>
            <RadioDot selected={settings.defaultService === svc.id} />
          </button>
        ))}
      </div>
    </section>
  );
}
