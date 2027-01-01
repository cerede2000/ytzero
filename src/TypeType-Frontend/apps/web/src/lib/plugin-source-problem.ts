import { m } from "../paraglide/messages.js";
import type { SourceProblem } from "../types/plugins";

export function sourceProblemMessage(problem: SourceProblem): string {
  const source =
    problem.tier === "official"
      ? m.admin_plugins_tier_official()
      : m.admin_plugins_tier_community();
  switch (problem.code) {
    case "index_not_found":
      return m.admin_plugins_source_not_found({ source });
    case "index_http_error":
      return m.admin_plugins_source_http_error({ source, status: problem.status ?? 0 });
    case "index_invalid":
      return m.admin_plugins_source_invalid({ source });
  }
  return m.admin_plugins_source_unreachable({ source });
}
