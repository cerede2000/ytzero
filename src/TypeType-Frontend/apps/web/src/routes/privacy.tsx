import { createFileRoute } from "@tanstack/react-router";
import { PrivacyThread } from "../components/privacy-thread";
import { useInstance } from "../hooks/use-instance";
import { INSTALL_COMMAND, INSTALL_SCRIPT, LICENSES, repoUrl } from "../lib/privacy-links";
import { ADMIN_VIEW, OPTIONAL_FEATURES } from "../lib/privacy-optional";
import { VISIT_STEPS } from "../lib/privacy-visit";
import { m } from "../paraglide/messages.js";

const SECTION_TITLE =
  "mt-16 mb-2 text-[0.8125rem] font-medium uppercase tracking-[0.06em] text-fg-soft";
const SECTION_INTRO = "mb-6 text-fg-muted";
const ROW = "border-b border-border py-4";

const LICENSE_NAMES: Record<(typeof LICENSES)[number]["repo"], () => string> = {
  "TypeType-Server": m.privacy_license_server,
  "TypeType-Live": m.privacy_license_live,
  "TypeType-Downloader": m.privacy_license_downloader,
  "TypeType-Frontend": m.privacy_license_web,
  "TypeType-Token": m.privacy_license_token,
  "TypeType-Player": m.privacy_license_player,
  TypeType: m.privacy_license_installer,
};

const SECTIONS = [
  ["short", m.privacy_short_title],
  ["visit", m.privacy_visit_title],
  ["optional", m.privacy_optional_title],
  ["admin", m.privacy_admin_title],
  ["own", m.privacy_own_title],
  ["licenses", m.privacy_licenses_title],
  ["instance", m.privacy_instance_title],
] as const;

const SHORT = [
  m.privacy_short_guest,
  m.privacy_short_account,
  m.privacy_short_services,
  m.privacy_short_optional,
  m.privacy_short_code,
];

function AdminNotice({ notice }: { notice: string | null | undefined }) {
  if (!notice) return <p className={`${ROW} text-fg-muted`}>{m.privacy_instance_empty()}</p>;
  return (
    <>
      <p className={`${ROW} text-sm text-fg-soft`}>{m.privacy_instance_by()}</p>
      {notice.split(/\n\s*\n/).map((paragraph) => (
        <p key={paragraph} className={`${ROW} whitespace-pre-line text-fg`}>
          {paragraph}
        </p>
      ))}
    </>
  );
}

function PrivacyPage() {
  const { data: instance } = useInstance();
  return (
    <article className="mx-auto max-w-[46rem] px-5 pt-14 pb-24 text-base leading-relaxed">
      <h1 className="text-3xl font-semibold tracking-tight text-fg">{m.privacy_page_title()}</h1>
      <p className="mt-3 text-[1.0625rem] text-fg-muted">{m.privacy_page_intro()}</p>
      <nav
        aria-label={m.privacy_toc_label()}
        className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-[0.9375rem]"
      >
        {SECTIONS.map(([id, title]) => (
          <a key={id} href={`#${id}`} className="text-accent hover:underline">
            {title()}
          </a>
        ))}
      </nav>

      <h2 id="short" className={SECTION_TITLE}>
        {m.privacy_short_title()}
      </h2>
      <ul className="border-t border-border">
        {SHORT.map((line) => {
          const text = line();
          return (
            <li key={text} className={`${ROW} text-[1.0625rem] text-fg`}>
              {text}
            </li>
          );
        })}
      </ul>

      <h2 id="visit" className={SECTION_TITLE}>
        {m.privacy_visit_title()}
      </h2>
      <p className={SECTION_INTRO}>{m.privacy_visit_intro()}</p>
      <PrivacyThread blocks={VISIT_STEPS} numbered />

      <h2 id="optional" className={SECTION_TITLE}>
        {m.privacy_optional_title()}
      </h2>
      <p className={SECTION_INTRO}>{m.privacy_optional_intro()}</p>
      <PrivacyThread blocks={OPTIONAL_FEATURES} instance={instance} />

      <h2 id="admin" className={SECTION_TITLE}>
        {m.privacy_admin_title()}
      </h2>
      <p className={SECTION_INTRO}>{m.privacy_admin_intro()}</p>
      <PrivacyThread blocks={[ADMIN_VIEW]} />

      <h2 id="own" className={SECTION_TITLE}>
        {m.privacy_own_title()}
      </h2>
      <div className="border-t border-border">
        <p className={`${ROW} text-fg`}>{m.privacy_own_body()}</p>
        <pre className="overflow-x-auto border-b border-border bg-surface p-4 font-mono text-[0.9375rem] text-fg">
          {INSTALL_COMMAND}
        </pre>
        <p className={ROW}>
          <a
            href={INSTALL_SCRIPT}
            target="_blank"
            rel="noreferrer"
            className="text-accent hover:underline"
          >
            {m.privacy_own_script()}
          </a>
        </p>
      </div>

      <h2 id="licenses" className={SECTION_TITLE}>
        {m.privacy_licenses_title()}
      </h2>
      <dl className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] border-t border-border">
        {LICENSES.map(({ repo, spdx }) => (
          <div key={repo} className="contents">
            <dt className={ROW}>
              <a
                href={repoUrl(repo)}
                target="_blank"
                rel="noreferrer"
                className="text-accent hover:underline"
              >
                {LICENSE_NAMES[repo]()}
              </a>
            </dt>
            <dd className={`${ROW} text-fg-muted`}>
              {repo === "TypeType-Server" ? m.privacy_license_server_note() : spdx}
            </dd>
          </div>
        ))}
      </dl>

      <h2 id="instance" className={SECTION_TITLE}>
        {m.privacy_instance_title()}
      </h2>
      <div className="border-t border-border">
        <AdminNotice notice={instance?.privacyNotice} />
      </div>
    </article>
  );
}

export const Route = createFileRoute("/privacy")({ component: PrivacyPage });
