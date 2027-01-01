type PointerMove = { type: string; clientX: number; clientY: number; stopPropagation: () => void };

// WebKit sends a move at the unchanged cursor position whenever the content under a still cursor scrolls or changes,
// as the fullscreen Twitch chat does with each message; the player skin took every one for activity and kept showing
// its controls. Each move type keeps its own last position, since one real move fires a pointermove and a mousemove.
export function createStationaryPointerFilter(): (event: PointerMove) => void {
  const last = new Map<string, string>();
  return (event) => {
    const position = `${event.clientX},${event.clientY}`;
    if (last.get(event.type) === position) {
      event.stopPropagation();
      return;
    }
    last.set(event.type, position);
  };
}
