import { useCallback, useEffect, useState } from "react";
import { Tv, Unplug } from "lucide-react";
import { api } from "../../api";
import { useI18n } from "../../i18n";
import { img } from "../../img";
import Popconfirm from "../Popconfirm";
import { Alert, Badge, Button, SettingRow, SettingsSection } from "../ui";
import "./YouTubeOAuthSetting.css";

const POLL_MS = 5_000;

type Status = Awaited<ReturnType<typeof api.youtubeOAuth.status>>;
type Pending = { userCode: string; verificationUrl: string; expiresAt: number };

/** Signing this profile in to YouTube with a code, as a television does. */
export default function YouTubeOAuthSetting() {
  const { t } = useI18n();
  const [status, setStatus] = useState<Status | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => api.youtubeOAuth.status().then(setStatus).catch(() => setStatus({ connected: false })), []);
  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (!pending) return;
    let stopped = false;
    let timer = 0;
    const stop = (ok: boolean) => { setPending(null); setFailed(!ok); };
    const poll = async () => {
      // A request that fails in passing is asked again until the code expires.
      const result = await api.youtubeOAuth.poll().catch(() => null);
      if (stopped) return;
      if (result?.status === "success") { await load(); if (!stopped) stop(true); }
      else if (result?.status === "denied" || result?.status === "expired" || Date.now() >= pending.expiresAt) stop(false);
      else timer = window.setTimeout(() => void poll(), POLL_MS);
    };
    timer = window.setTimeout(() => void poll(), POLL_MS);
    return () => { stopped = true; window.clearTimeout(timer); };
  }, [pending, load]);

  const connect = async () => {
    setBusy(true); setFailed(false);
    try {
      const result = await api.youtubeOAuth.start();
      if (!result.userCode || !result.verificationUrl || !result.expiresAt) setFailed(true);
      else setPending({ userCode: result.userCode, verificationUrl: result.verificationUrl, expiresAt: result.expiresAt });
    } catch { setFailed(true); }
    finally { setBusy(false); }
  };
  const disconnect = async () => {
    setBusy(true); setFailed(false);
    try { await api.youtubeOAuth.disconnect(); } catch { setFailed(true); }
    await load();
    setBusy(false);
  };

  if (!status) return null;
  return <SettingsSection title="YouTube TV" description={t("youtubeOAuthHint")}>
    {failed && <Alert variant="danger">{t("youtubeOAuthFailed")}</Alert>}
    {pending ? <SettingRow
      label={t("youtubeOAuthCode")}
      description={<>{t("youtubeOAuthVisit")} <a href={pending.verificationUrl} target="_blank" rel="noreferrer">{pending.verificationUrl.replace(/^https?:\/\/(www\.)?/, "")}</a><br />{t("youtubeOAuthConnecting")}</>}
    >
      <div className="yt-oauth-control">
        <Badge className="yt-oauth-code" variant="accent">{pending.userCode}</Badge>
        <Button onClick={() => setPending(null)}>{t("cancel")}</Button>
      </div>
    </SettingRow> : status.connected ? <SettingRow label={status.channelName || t("youtubeOAuthConnected")} description={status.email || t("youtubeOAuthConnected")}>
      <div className="yt-oauth-control">
        {status.channelThumb && <img className="yt-oauth-thumb" src={img(status.channelThumb)} alt="" />}
        <Popconfirm message={t("youtubeOAuthDisconnectConfirm")} confirmLabel={t("youtubeOAuthDisconnect")} onConfirm={() => void disconnect()}>
          <Button variant="danger" disabled={busy} leadingIcon={<Unplug />}>{t("youtubeOAuthDisconnect")}</Button>
        </Popconfirm>
      </div>
    </SettingRow> : <SettingRow label="YouTube">
      <Button variant="primary" disabled={busy} onClick={() => void connect()} leadingIcon={<Tv />}>{t("youtubeOAuthConnect")}</Button>
    </SettingRow>}
  </SettingsSection>;
}
