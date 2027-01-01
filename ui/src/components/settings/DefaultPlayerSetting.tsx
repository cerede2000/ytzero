import { useI18n } from "../../i18n";
import { SelectMenu, SettingRow } from "../ui";
import { useSabrEnabled } from "./useSabrEnabled";

/** How videos open. SABR is offered where the instance runs it, and stays listed while it is the saved choice. */
export default function DefaultPlayerSetting({ value, onChange }: { value: string; onChange: (next: string) => void }) {
  const { t } = useI18n();
  const sabrOffered = useSabrEnabled() || value === "sabr";
  return (
    <SettingRow label={t("defaultPlayer")} description={sabrOffered ? `${t("defaultPlayerHint")} ${t("defaultPlayerSabrHint")}` : t("defaultPlayerHint")}>
      <SelectMenu
        label={t("defaultPlayer")}
        value={value}
        options={[
          { value: "youtube", label: t("defaultPlayerYouTube") },
          { value: "stream", label: t("defaultPlayerStream") },
          ...(sabrOffered ? [{ value: "sabr", label: t("defaultPlayerSabr") }] : []),
        ]}
        onChange={onChange}
      />
    </SettingRow>
  );
}
