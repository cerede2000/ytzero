/** Pauses the player drawn in this frame, whichever of the two players it is. */
export function pausePlayerIn(frame: Element | null): void {
  const vidstackPlayer = frame?.querySelector("[data-media-player]") ?? null;
  if (!vidstackPlayer) {
    frame?.querySelector("video")?.pause();
    return;
  }
  // Vidstack is already loaded when its player is on the page; Video.js users never fetch it.
  void import("./vidstack").then(({ MediaRemoteControl }) => {
    const remote = new MediaRemoteControl();
    remote.setTarget(vidstackPlayer);
    // No trigger event: the remote would send the request from the pressed button, which sits outside the player.
    remote.pause();
  });
}
