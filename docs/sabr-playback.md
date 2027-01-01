# SABR playback

Anonymous playback through the [TypeType](https://github.com/TypeType-Video) SABR engine, inside the YT Zero
container. It is off by default. When it cannot play a video, the existing direct player does.

## Enabling

Set `SABR_ENABLED=1` and give the container shared memory for the browser (`shm_size: 1gb` in Compose,
`--shm-size 1g` with `docker run`; Docker's 64 MB default is too small for Chromium). The media held for playback is
bounded to a sixth of the container's memory limit, between 512 MB and 2 GB; `SABR_SESSION_BYTE_BUDGET_MB` overrides
it. Budget for the browser on top of that.

Run it with an init process too (`init: true` in Compose, `--init` with `docker run`): after a crash of the token
service, the browser's processes would otherwise stay as zombies until the container restarts.

Without `SABR_ENABLED=1`, or without `SABR_HOME` (default `/opt/ytzero/sabr`) holding the engine, no process is
started and `/api/sabr/status` answers `off`. The image carries the browser either way, which makes it larger.

## Processes and ports

The server starts, in this order, and restarts alone when one dies (1 s doubling to 5 min, reset after 10 minutes
healthy):

| Process | Listens on | Variable |
|---|---|---|
| Xvfb, display `:99` | local socket only | |
| TypeType-Token and its headed Chromium | `127.0.0.1:8081` | `TOKEN_PORT` |
| SABR engine | `127.0.0.1:8091` | `SABR_ENGINE_PORT` |

Neither service has authentication: both are reachable from inside the container only. With host networking they are
reachable by the host's local processes. Their output goes to the container's log; signed media URLs and tokens are
redacted from the engine's lines. They receive a minimal environment, without the server's secrets.

## API

- `GET /api/sabr/status`: `{enabled, state}` with `off`, `starting`, `ready`, `refused` or `down`.
- `GET /api/videos/:id/sabr/options`: the video's formats.
- `/api/sabr/playback/*`: the engine's playback routes. A session answers only the profile that created it.

Child profiles are refused, and the access rules are those of direct playback (no private, unavailable, members-only,
live or upcoming video).

| Answer | Meaning for the player |
|---|---|
| `409 sabr_unavailable` | not enabled or not running: use the direct player |
| `422 sabr_session_refused` | YouTube refused the session or this playback: use the direct player |
| `422 youtube_refused` | YouTube refuses this video to an anonymous viewer |
| `503` with `Retry-After` | passing trouble: retry |

## Verdict and fallback

YouTube judges an anonymous session when it is created, and the verdict sticks. In tests about 1 session in 5 was
accepted; a refused one plays only about the first minute.

The policy is to keep the session received and hand playback to the direct player. A refusal never creates another
identity: no candidate or promotion, no forced renewal, no restart to obtain a different session. A new session only
comes from its normal expiry (about 12 hours) or a crash.

When YouTube puts a session on hold, asks it for attestation, or tells the token service it is not a bot's, the
engine records it against the generation that playback was opened with; a replaced generation's refusal is ignored.
A 403, an error or empty replies on one video's media only end that playback (`422 sabr_session_refused`), and other
videos are still tried. For 30
minutes, options and new playbacks answer `422 sabr_session_refused` without asking YouTube. After that one playback
may try the same session again; if it is not refused, the others follow a minute later. A new generation clears the
record.

## Pinned revisions and licences

| Component | Revision | Licence |
|---|---|---|
| TypeType-Server (engine) | `9bbe9f1efaed4013a732baefb64572082bc618af` | AGPL-3.0 |
| TypeType-Token | `1ca1c18b7e06c7e834e4e93bfab64941e91181c5` | MIT |
| Chromium | the Playwright version in the token service's lockfile | BSD and others |

The engine's sources are in `sabr/engine/`. `sabr/token/keep-session.patch` makes the token service keep a usable
session and listen on loopback; the image build fails if it no longer applies. Licence texts are in
`/opt/ytzero/sabr/LICENSES`.

## Limits

- Anonymous only: no account, no cookies. Age-restricted and members-only videos are refused.
- No live streams.
- YouTube can refuse or slow down the machine's IP address.
- Playback sessions live in memory: a restart ends them, and with several server instances a session only answers on
  the instance that created it.
- `Dockerfile.railway` does not include SABR.
