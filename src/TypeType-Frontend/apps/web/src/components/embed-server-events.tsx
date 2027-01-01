import { useServerEvents } from "../hooks/use-server-events";

export function EmbedServerEvents() {
  useServerEvents();
  return null;
}
