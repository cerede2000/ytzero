import { SlidersHorizontal } from "lucide-react";
import type { Recommender } from "../../hooks/use-recommender";
import { m } from "../../paraglide/messages.js";
import { ToggleSwitch } from "../../settings/settings-toggle-switch";
import { GROUP } from "./algorithm-classes";
import { Row } from "./algorithm-row";
import { SectionLabel } from "./algorithm-section-label";

export function AlgorithmSwitch({ recommender }: { recommender: Recommender }) {
  const { settings, setEnabled } = recommender;
  return (
    <section className="flex flex-col gap-3">
      <SectionLabel label={m.algo_home_label()} icon={SlidersHorizontal} />
      <div className={GROUP}>
        <Row
          label={m.algo_home_toggle()}
          description={settings.enabled ? m.algo_home_on_hint() : m.algo_home_off_hint()}
        >
          <ToggleSwitch
            checked={settings.enabled}
            ariaLabel={m.algo_home_toggle()}
            onClick={() => setEnabled(!settings.enabled)}
          />
        </Row>
      </div>
    </section>
  );
}
