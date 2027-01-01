[Feature]: Audio-only background playback on mobile (iOS / Android)

### Type of request

New feature — mobile background audio playback.

### What problem would this solve?

On iOS Safari, switching tabs or locking the screen kills the audio because TypeType plays everything through MSE. The `playback-lifecycle-observer` does its job — it catches the visibility change and refuses the programmatic pause — but iOS tears down the `MediaSource` connection at the OS level, and there's nothing JS can do about it.

The current `audioOnlyPlayback` setting routes through the same MSE path (`use-watch-audio-only-source.ts` → `audio_only.go`), so it has the same problem.

This makes TypeType unusable as a music player on phones. You can't lock your screen and keep listening.

### What would you like to see?

A native `<audio>` element with HLS for audio-only mode, instead of MSE. Safari handles HLS natively without MediaSource, so it survives background/lock screen. On Android Chrome, hls.js fills the gap.

Something like:

```
GET /api/audio/{videoId}/index.m3u8
```

The server resolves the best audio-only stream (AAC, not Opus — Opus causes an infinite spinner on Safari) and serves an HLS manifest pointing to proxied segments.

The existing `media-session-sync.tsx` already handles metadata and play/pause. It would need `previoustrack`/`nexttrack` handlers for playlist navigation while the screen is locked.

### Gotchas from a real implementation

I've shipped this on another YouTube frontend and ran into several traps that aren't obvious upfront:

- **iOS won't start audio without a user gesture.** A one-time `pointerdown` → `audio.play().then(() => audio.pause())` unlocks the audio context. Without this, nothing plays on first load.

- **Content-Length is mandatory on iOS.** If the audio proxy streams the response with `Transfer-Encoding: chunked` (which most runtimes default to when piping a fetch body), Safari shows an infinite spinner. The proxy has to buffer each range into a known-size response. This was the single hardest bug to find — it works fine on desktop, only breaks on iPhone.

- **googlevideo rejects open-ended Range requests.** `Range: bytes=N-` gets a 403. Only bounded ranges (`bytes=N-M`) return 206. The proxy needs to cap each request (something like 8 MB chunks).

- **Opus = broken on Safari.** The audio format must be AAC (`acodec^=mp4a`). Opus streams cause a silent infinite spinner, no error, no console message.

- **Switching from video to audio must reuse the same element key.** If the audio player creates a new `<audio>` element, iOS treats it as a new media session that needs a fresh user gesture. Sharing a React key between the video and audio elements keeps the "activation" alive, so `play()` works without a tap.

- **HLS muxed from YouTube (itags 91-96) is only reliable for live streams.** For VOD it's available on maybe 1 in 5 videos. Audio-only mode should resolve a dedicated audio stream, not rely on muxed HLS.

### Area

Frontend, Backend

### Anything else?

The `watch-queue-panel` could be extended to work in audio-only mode with background-aware track advancement (`ended` event → next track even when `document.hidden`). Combined with the Media Session `nexttrack`/`previoustrack` handlers, this would give a proper lock-screen music player experience.

A `navigator.wakeLock.request("screen")` during active playback would also prevent the device from sleeping mid-listen, but that's a nice-to-have.

Android is less problematic — MSE can sometimes survive in background with Media Session active — but a native `<audio>` path works there too and is more reliable.
