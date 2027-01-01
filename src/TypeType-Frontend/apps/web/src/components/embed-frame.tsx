import { type ReactNode, useState } from "react";
import { EmbedServerEvents } from "./embed-server-events";

type Props = {
  autoplay: boolean;
  children: ReactNode;
};

// A page can hold many embeds and a browser few connections per server: only a player in use follows the server.
export function EmbedFrame({ autoplay, children }: Props) {
  const [used, setUsed] = useState(autoplay);
  const use = () => setUsed(true);
  return (
    <div
      className="dark-surface fixed inset-0 bg-black"
      onPointerDownCapture={use}
      onKeyDownCapture={use}
    >
      {used && <EmbedServerEvents />}
      {children}
    </div>
  );
}
