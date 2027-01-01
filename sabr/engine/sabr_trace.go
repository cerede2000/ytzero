// Adapted from TypeType-Server (internal/api/sabr_trace.go), licensed under AGPL-3.0.
// Users, sessions of signed-in accounts, blocks, prewarming and session replacement are removed.

package main

import (
	"net/http"
	"time"

	"typetype.dev/server/internal/sabr"
)

// startupLogSpan is how long after its creation every request of a session is logged; later ones are logged only
// when slow or not ready, so a whole playback does not flood the log.
const (
	startupLogSpan = 20 * time.Second
	slowSabrCall   = 100 * time.Millisecond
)

// sabrTrace logs one step of a playback start with what joins it to the rest: the video, the session and its age,
// and the web player's trace id when it sends one.
func (s *Server) sabrTrace(r *http.Request, msg string, ss *sabr.Session, kv ...any) {
	attrs := make([]any, 0, len(kv)+8)
	if ss != nil {
		id := ss.ID
		if len(id) > 8 {
			id = id[:8]
		}
		attrs = append(attrs, "videoId", ss.VideoID, "session", id, "ageMs", ss.Age().Milliseconds())
	}
	if t := r.Header.Get("X-Playback-Trace-ID"); t != "" {
		attrs = append(attrs, "trace", t)
	}
	s.Log.Info(msg, append(attrs, kv...)...)
}

// startupStep tells whether a session request is worth a log line: during the start, or when it waited or failed.
func startupStep(ss *sabr.Session, took time.Duration, ok bool) bool {
	return ss.Age() < startupLogSpan || took >= slowSabrCall || !ok
}
