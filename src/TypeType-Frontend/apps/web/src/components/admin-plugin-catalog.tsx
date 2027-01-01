import { ExternalLink } from "lucide-react";
import { sourceProblemMessage } from "../lib/plugin-source-problem";
import { m } from "../paraglide/messages.js";
import type { CatalogEntry, PluginCatalog } from "../types/plugins";
import { PluginAgentStart } from "./plugin-agent-start";
import { PluginIcon } from "./plugin-icon";

type Props = {
  query: string;
  catalog: PluginCatalog | undefined;
  loading: boolean;
  pending: boolean;
  onQuery: (query: string) => void;
  onInstall: (entry: CatalogEntry) => void;
};

export function AdminPluginCatalog({
  query,
  catalog,
  loading,
  pending,
  onQuery,
  onInstall,
}: Props) {
  const entries = catalog?.entries ?? [];
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3 px-1">
        <div>
          <h2 className="text-sm font-semibold text-fg">{m.admin_plugins_catalog()}</h2>
          <p className="mt-1 text-xs text-fg-soft">{m.admin_plugins_catalog_description()}</p>
        </div>
        <input
          type="search"
          value={query}
          aria-label={m.admin_plugins_search()}
          placeholder={m.admin_plugins_search()}
          onChange={(event) => onQuery(event.target.value)}
          className="h-9 w-full max-w-xs rounded-md border border-border-strong bg-surface px-3 text-sm text-fg outline-none focus:border-fg-soft"
        />
      </div>
      {(catalog?.problems ?? []).map((problem) => (
        <p key={problem.url} className="px-1 text-xs text-danger-strong">
          {sourceProblemMessage(problem)}
        </p>
      ))}
      {loading ? (
        <p className="px-1 text-xs text-fg-soft">{m.admin_plugins_loading()}</p>
      ) : entries.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border px-4 py-6 text-center">
          <p className="text-sm text-fg">{m.admin_plugins_no_match()}</p>
          <PluginAgentStart />
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {entries.map((entry) => (
            <CatalogCard
              key={entry.id}
              entry={entry}
              pending={pending}
              onInstall={() => onInstall(entry)}
            />
          ))}
        </div>
      )}
    </section>
  );
}

function CatalogCard({
  entry,
  pending,
  onInstall,
}: {
  entry: CatalogEntry;
  pending: boolean;
  onInstall: () => void;
}) {
  const latest = entry.versions?.[0]?.version;
  return (
    <article className="flex flex-col gap-2 rounded-xl border border-border p-4">
      <div className="flex items-center gap-2">
        <PluginIcon src={entry.iconData} />
        <h3 className="text-sm font-medium text-fg">{entry.name}</h3>
        <span className="text-xs text-fg-soft">
          {latest && <span className="font-mono">{latest} · </span>}
          {entry.tier === "official"
            ? m.admin_plugins_tier_official()
            : m.admin_plugins_tier_community()}
        </span>
      </div>
      <p className="text-xs text-fg-muted">{entry.description}</p>
      <p className="text-xs text-fg-soft">
        {entry.author} · {entry.license} ·{" "}
        <a href={entry.repository} target="_blank" rel="noreferrer" className="hover:underline">
          {m.admin_plugins_source_code()}
        </a>
      </p>
      <div className="mt-auto flex justify-end pt-1">
        {entry.category === "integration" ? (
          entry.link && (
            <a
              href={entry.link}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-surface-strong px-3 text-xs font-medium text-fg hover:bg-surface-soft"
            >
              {m.admin_plugins_open_integration()}
              <ExternalLink size={12} />
            </a>
          )
        ) : entry.installedVersion ? (
          <span className="text-xs text-fg-soft">
            {m.admin_plugins_installed_version({ version: entry.installedVersion })}
          </span>
        ) : (
          <button
            type="button"
            disabled={pending}
            onClick={onInstall}
            className="h-8 rounded-md bg-fg px-3 text-xs font-medium text-app disabled:opacity-50"
          >
            {m.admin_plugins_install()}
          </button>
        )}
      </div>
    </article>
  );
}
