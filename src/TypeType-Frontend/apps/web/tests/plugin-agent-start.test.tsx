import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import {
  AgentPanel,
  agentCommand,
  PLUGIN_AGENTS,
  PluginAgentStart,
} from "../src/components/plugin-agent-start";
import { m } from "../src/paraglide/messages.js";

const SCRIPT =
  "https://raw.githubusercontent.com/TypeType-Video/TypeType-Plugin-Template/main/install.sh";

function text(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("'", "&#x27;");
}

test("offers the six agents as toggle buttons, none chosen yet", () => {
  const html = renderToStaticMarkup(<PluginAgentStart />);
  const buttons = html.match(/<button[^>]*>[\s\S]*?<\/button>/g) ?? [];

  expect(PLUGIN_AGENTS.map((agent) => agent.id)).toEqual([
    "claude",
    "codex",
    "opencode",
    "gemini",
    "cursor",
    "copilot",
  ]);
  expect(buttons).toHaveLength(6);
  buttons.forEach((button, index) => {
    expect(button).toContain('aria-pressed="false"');
    expect(button).toContain(PLUGIN_AGENTS[index].name);
  });
  expect(buttons[1]).not.toContain("<svg");
  expect(html).toContain(m.admin_plugins_agent_title());
  expect(html).not.toContain("curl");
});

test("links the script, the template and the plugin guide in new tabs", () => {
  const html = renderToStaticMarkup(<PluginAgentStart />);

  expect(Array.from(html.matchAll(/<a href="([^"]*)"/g), (match) => match[1])).toEqual([
    "https://github.com/TypeType-Video/TypeType-Plugin-Template/blob/main/install.sh",
    "https://github.com/TypeType-Video/TypeType-Plugin-Template",
    "https://typetype-video.github.io/Docs-TypeType/developers/plugins/",
  ]);
  expect(html.match(/target="_blank" rel="noreferrer"/g)).toHaveLength(3);
});

test("gives each agent the install command with its own name", () => {
  for (const agent of PLUGIN_AGENTS) {
    const html = renderToStaticMarkup(
      <AgentPanel agent={agent} copied={false} onCopy={() => {}} />,
    );

    expect(agentCommand(agent.id)).toBe(`curl -fsSL ${SCRIPT} | sh -s -- ${agent.id}`);
    expect(html).toContain(`<code`);
    expect(html).toContain(agentCommand(agent.id));
    expect(html).toContain(text(m.admin_plugins_agent_explain({ agent: agent.name })));
    expect(html).toContain(text(m.admin_plugins_agent_next({ agent: agent.name })));
    expect(html.includes(m.admin_plugins_agent_opencode_models())).toBe(agent.id === "opencode");
  }
});

test("says the command was copied", () => {
  const [claude] = PLUGIN_AGENTS;
  const idle = renderToStaticMarkup(<AgentPanel agent={claude} copied={false} onCopy={() => {}} />);
  const done = renderToStaticMarkup(<AgentPanel agent={claude} copied onCopy={() => {}} />);

  expect(idle).toContain(m.admin_plugins_agent_copy());
  expect(done).toContain(m.admin_plugins_agent_copied());
  expect(done).not.toContain(`>${m.admin_plugins_agent_copy()}<`);
});
