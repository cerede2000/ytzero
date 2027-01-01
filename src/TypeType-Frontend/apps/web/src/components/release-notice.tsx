import { type ComponentType, lazy, Suspense, useEffect } from "react";
import { useCurrentSettings } from "../hooks/use-current-settings";
import { noticeSeen } from "../lib/release-notice";
import { useReleaseNoticeStore } from "../stores/release-notice-store";

const SHOW_DELAY_MS = 2500;

// A page left open while the instance is updated no longer finds this file: an announcement must not break it.
const ReleaseNoticeDialog = lazy<ComponentType>(() =>
  import("./release-notice-dialog").then(
    (module) => ({ default: module.ReleaseNoticeDialog }),
    () => ({ default: UnavailableNotice }),
  ),
);

function UnavailableNotice() {
  useEffect(() => {
    useReleaseNoticeStore.setState({ open: false });
  }, []);
  return null;
}

/** Opens what the release brings: by itself once per release, then from the star or the settings. */
export function ReleaseNotice({ announces = true }: { announces?: boolean }) {
  const { settingsReady } = useCurrentSettings();
  const open = useReleaseNoticeStore((state) => state.open);
  const show = useReleaseNoticeStore((state) => state.show);

  useEffect(() => {
    if (!announces || !settingsReady || noticeSeen()) return;
    const timer = window.setTimeout(() => {
      if (!noticeSeen()) show();
    }, SHOW_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [announces, settingsReady, show]);

  if (!open) return null;
  return (
    <Suspense fallback={null}>
      <ReleaseNoticeDialog />
    </Suspense>
  );
}
