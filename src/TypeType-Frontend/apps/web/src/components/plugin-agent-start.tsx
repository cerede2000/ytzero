import { Check, Copy, ExternalLink } from "lucide-react";
import { type ReactNode, useEffect, useId, useState } from "react";
import type { SimpleIcon } from "simple-icons";
import { siClaudecode, siCursor, siGithubcopilot, siGooglegemini, siOpencode } from "simple-icons";
import { m } from "../paraglide/messages.js";

const TEMPLATE_URL = "https://github.com/TypeType-Video/TypeType-Plugin-Template";
const SCRIPT_URL = `${TEMPLATE_URL}/blob/main/install.sh`;
const RAW_SCRIPT_URL =
  "https://raw.githubusercontent.com/TypeType-Video/TypeType-Plugin-Template/main/install.sh";
const GUIDE_URL = "https://typetype-video.github.io/Docs-TypeType/developers/plugins/";

type Agent = { id: string; name: string; icon?: SimpleIcon };

export const PLUGIN_AGENTS: Agent[] = [
  { id: "claude", name: "Claude Code", icon: siClaudecode },
  { id: "codex", name: "Codex" },
  { id: "opencode", name: "OpenCode", icon: siOpencode },
  { id: "gemini", name: "Gemini CLI", icon: siGooglegemini },
  { id: "cursor", name: "Cursor", icon: siCursor },
  { id: "copilot", name: "GitHub Copilot", icon: siGithubcopilot },
];

export function agentCommand(agentId: string) {
  return `curl -fsSL ${RAW_SCRIPT_URL} | sh -s -- ${agentId}`;
}

export function PluginAgentStart() {
  const [chosen, setChosen] = useState<Agent | null>(null);
  const [copied, setCopied] = useState(false);
  const panelId = useId();

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  function choose(agent: Agent) {
    setChosen(agent);
    setCopied(false);
  }

  async function copy(command: string) {
    try {
      await navigator.clipboard.writeText(command);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="mt-4 space-y-3 text-left">
      <p className="text-center text-sm font-medium text-fg">{m.admin_plugins_agent_title()}</p>
      <div className="flex flex-wrap justify-center gap-2">
        {PLUGIN_AGENTS.map((agent) => (
          <button
            key={agent.id}
            type="button"
            aria-pressed={chosen?.id === agent.id}
            aria-controls={panelId}
            onClick={() => choose(agent)}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border-strong px-3 text-xs font-medium text-fg hover:bg-surface-soft aria-pressed:border-fg aria-pressed:bg-surface-strong"
          >
            {agent.icon && (
              <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="size-3.5">
                <path d={agent.icon.path} />
              </svg>
            )}
            {agent.name}
          </button>
        ))}
      </div>
      <div id={panelId} aria-live="polite">
        {chosen && <AgentPanel agent={chosen} copied={copied} onCopy={copy} />}
      </div>
      <div className="flex flex-wrap justify-center gap-x-4 gap-y-1">
        <ExternalAnchor href={SCRIPT_URL}>{m.admin_plugins_agent_read_script()}</ExternalAnchor>
        <ExternalAnchor href={TEMPLATE_URL}>{m.admin_plugins_agent_template()}</ExternalAnchor>
        <ExternalAnchor href={GUIDE_URL}>{m.admin_plugins_guide()}</ExternalAnchor>
      </div>
    </div>
  );
}

export function AgentPanel({
  agent,
  copied,
  onCopy,
}: {
  agent: Agent;
  copied: boolean;
  onCopy: (command: string) => void;
}) {
  const command = agentCommand(agent.id);
  return (
    <div className="space-y-2 rounded-lg bg-surface p-3">
      <p className="text-xs text-fg-muted">
        {m.admin_plugins_agent_explain({ agent: agent.name })}
      </p>
      <div className="flex items-center gap-2">
        <code className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap rounded-md border border-border px-2 py-1.5 font-mono text-xs text-fg">
          {command}
        </code>
        <button
          type="button"
          onClick={() => onCopy(command)}
          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md bg-fg px-3 text-xs font-medium text-app"
        >
          {copied ? <Check size={13} /> : <Copy size={13} />}
          {copied ? m.admin_plugins_agent_copied() : m.admin_plugins_agent_copy()}
        </button>
      </div>
      <p className="text-xs text-fg-muted">{m.admin_plugins_agent_next({ agent: agent.name })}</p>
      {agent.id === "opencode" && (
        <p className="text-xs text-fg-soft">{m.admin_plugins_agent_opencode_models()}</p>
      )}
    </div>
  );
}

function ExternalAnchor({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-1.5 text-sm font-medium text-accent hover:underline"
    >
      {children}
      <ExternalLink size={13} />
    </a>
  );
}
