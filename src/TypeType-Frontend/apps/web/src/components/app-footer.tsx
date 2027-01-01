import { siDiscord, siFluxer, siGithub, siGithubsponsors } from "simple-icons";
import { useInterfaceLocale } from "../hooks/use-interface-locale";
import { DISCORD_INVITE_URL } from "../lib/discord";
import { FLUXER_URL } from "../lib/fluxer";
import { m } from "../paraglide/messages.js";
import { ServiceIcon } from "./service-icon";

const COMMUNITY_URL = "https://github.com/TypeType-Video";
const SPONSOR_URL = "https://github.com/sponsors/Priveetee";

export function AppFooter() {
  useInterfaceLocale();
  return (
    <footer className="mt-12 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-t border-border px-3 py-5 text-xs text-fg-soft">
      <a
        href={COMMUNITY_URL}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center gap-1.5 text-fg-muted hover:text-fg"
      >
        <ServiceIcon path={siGithub.path} color="currentColor" label="GitHub" />
        {m.shell_built_by_community()}
      </a>
      <a
        href={FLUXER_URL}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center gap-1.5 text-fg-muted hover:text-fg"
      >
        <ServiceIcon path={siFluxer.path} color={`#${siFluxer.hex}`} label="Fluxer" />
        Fluxer
      </a>
      <a
        href={DISCORD_INVITE_URL}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center gap-1.5 text-fg-muted hover:text-fg"
      >
        <ServiceIcon path={siDiscord.path} color={`#${siDiscord.hex}`} label="Discord" />
        Discord
      </a>
      <a
        href={SPONSOR_URL}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center gap-1.5 text-accent hover:text-accent-strong"
      >
        <ServiceIcon
          path={siGithubsponsors.path}
          color={`#${siGithubsponsors.hex}`}
          label={m.shell_support_typetype()}
        />
        {m.shell_support_typetype()}
      </a>
    </footer>
  );
}
