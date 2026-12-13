import { type FormEvent, useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, Search } from "lucide-react";
import { IconButton } from "../components/ui/Button";
import { useI18n } from "../i18n";

type TopBarSearchProps = {
  // Small screens collapse the field behind an icon; opening it lets the field
  // take the whole top bar instead of the few pixels left between icons.
  mobileOpen: boolean;
  onMobileOpenChange: (open: boolean) => void;
};

export default function TopBarSearch({ mobileOpen, onMobileOpenChange }: TopBarSearchProps) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => setQ(params.get("q") ?? ""), [params]);

  useEffect(() => {
    if (mobileOpen) inputRef.current?.focus();
  }, [mobileOpen]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    navigate(q.trim() ? `/search?q=${encodeURIComponent(q.trim())}` : "/");
    onMobileOpenChange(false);
    inputRef.current?.blur();
  };

  return (
    <>
      <IconButton
        variant="ghost"
        className="topbar-search-close"
        label={t("back")}
        icon={<ArrowLeft size={20} />}
        onClick={() => onMobileOpenChange(false)}
      />
      <form className="search-wrap" role="search" onSubmit={submit}>
        <input
          ref={inputRef}
          type="search"
          enterKeyHint="search"
          placeholder={t("searchPlaceholder")}
          value={q}
          onChange={(event) => setQ(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape" && mobileOpen) onMobileOpenChange(false);
          }}
        />
        <button type="submit" className="search-btn" aria-label={t("search")}>
          <Search />
        </button>
      </form>
      <IconButton
        variant="ghost"
        className="topbar-search-toggle"
        label={t("search")}
        icon={<Search size={20} />}
        onClick={() => onMobileOpenChange(true)}
      />
    </>
  );
}
