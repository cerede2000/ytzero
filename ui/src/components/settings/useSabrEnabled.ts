import { useEffect, useState } from "react";
import { http } from "../../apiHttp";

/** Whether this instance runs the SABR service, so its player can be offered. */
export function useSabrEnabled(): boolean {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    let cancelled = false;
    http<{ enabled: boolean }>("/sabr/status", undefined, { suppressAuthenticationNavigation: true })
      .then((status) => { if (!cancelled) setEnabled(status.enabled === true); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);
  return enabled;
}
