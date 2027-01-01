import { m } from "../paraglide/messages.js";
import { XMAS_ACTION, XMAS_PANEL } from "./xmas-panel";

export function XmasError({ onClose }: { onClose: () => void }) {
  return (
    <div role="alert" className={XMAS_PANEL}>
      <p className="leading-relaxed">{m.xmas_error()}</p>
      <button type="button" onClick={onClose} className={XMAS_ACTION}>
        {m.xmas_close()}
      </button>
    </div>
  );
}
