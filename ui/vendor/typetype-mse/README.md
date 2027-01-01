# TypeType MSE player (vendored)

Source: https://github.com/TypeType-Video/TypeType-Player
Commit: `5247c8dda4ae8b0a4e6a3b24fc92827c724ecf44`
Licence: MIT (see `LICENSE`)

`src/` is an unmodified copy. Do not edit it here: take a newer commit upstream and copy it again.
Imported only as `@typetype/mse`, and only through a dynamic import so it stays in its own chunk.

`ui/src/sabrEngine.ts` reaches one private member (`deps.playback.create`) to learn the ids of the
sessions the player opens. Check it when updating.
