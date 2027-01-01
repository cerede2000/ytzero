// Adapted from TypeType-Server (internal/api/session_acceptance.go and session_proof.go), licensed under AGPL-3.0.

package main

import (
	"context"
	"errors"
	"net/http"
	"os"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"typetype.dev/server/internal/httpx"
	"typetype.dev/server/internal/sabr"
)

const (
	checkAtMs      = 120_000
	acceptanceRest = 2 * time.Minute
	proofWait      = 10 * time.Second
	proofTailMs    = 10_000
	referenceVideo = "aqz-KE-bpKQ"
)

type acceptanceState string

const (
	stateOK         acceptanceState = "ok"
	stateRecovering acceptanceState = "recovering"
	stateBlocked    acceptanceState = "blocked"
)

type acceptance struct {
	s           *Server
	tries       int
	gap         time.Duration
	running     atomic.Bool
	restUntil   atomic.Int64
	state       atomic.Value
	mu          sync.Mutex
	lastVideo   string
	candidateMu sync.Mutex
}

func (s *Server) startAcceptance() {
	a := &acceptance{s: s, tries: 30, gap: 2 * time.Second}
	a.state.Store(stateOK)
	if v := os.Getenv("YOUTUBE_SESSION_REPLACEMENTS"); v != "" {
		if n, ok := atoiBounded(v, 0, 60); ok {
			a.tries = n
		}
	}
	s.acceptance = a
	s.Sabr.SetOnHold(func(reason, videoID string, atMs int64) { a.onHold(reason, videoID, atMs) })
}

func atoiBounded(v string, lo, hi int) (int, bool) {
	n := 0
	for _, c := range strings.TrimSpace(v) {
		if c < '0' || c > '9' {
			return 0, false
		}
		n = n*10 + int(c-'0')
	}
	return min(max(n, lo), hi), true
}

func (a *acceptance) played(videoID string) {
	a.mu.Lock()
	a.lastVideo = videoID
	a.mu.Unlock()
}

func (a *acceptance) State() acceptanceState {
	return a.state.Load().(acceptanceState)
}

func (a *acceptance) onHold(reason, videoID string, atMs int64) bool {
	if time.Now().UnixMilli() < a.restUntil.Load() || !a.running.CompareAndSwap(false, true) {
		return false
	}
	go a.recover(reason, "", videoID, atMs)
	return true
}

func (a *acceptance) recover(reason, last, refusedVideo string, refusedAtMs int64) {
	defer a.running.Store(false)
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Minute)
	defer cancel()
	if last == "" {
		a.mu.Lock()
		last = a.lastVideo
		a.mu.Unlock()
	}
	if last == "" {
		last = refusedVideo
	}
	if last == "" {
		last = referenceVideo
	}
	if a.passes(ctx, last, "") {
		a.state.Store(stateOK)
		a.s.Log.Info("youtube_session kept", "reason", reason, "refusedVideo", refusedVideo, "atMs", refusedAtMs)
		return
	}
	a.state.Store(stateRecovering)
	a.s.Log.Warn("youtube_session recovering", "reason", reason, "refusedVideo", refusedVideo, "atMs", refusedAtMs)
	if a.tryPool(ctx, reason) {
		a.state.Store(stateOK)
		a.s.Log.Info("youtube_session pool_hit", "reason", reason)
		return
	}
	if a.hunt(ctx, reason, last) {
		a.state.Store(stateOK)
		a.restUntil.Store(time.Now().Add(acceptanceRest).UnixMilli())
		return
	}
	a.state.Store(stateBlocked)
	a.s.Log.Warn("youtube_session blocked", "reason", reason, "tries", a.tries)
	a.restUntil.Store(time.Now().Add(acceptanceRest).UnixMilli())
}

func (a *acceptance) tryPool(ctx context.Context, reason string) bool {
	if a.s.pool == nil {
		return false
	}
	gen, ok := a.s.pool.take()
	if !ok {
		return false
	}
	a.candidateMu.Lock()
	defer a.candidateMu.Unlock()
	if err := a.s.Sabr.Token().Promote(ctx, gen); err != nil {
		a.s.Log.Warn("pool_promote_failed", "generation", gen, "err", err)
		return false
	}
	a.s.Log.Info("pool_promote_ok", "reason", reason, "generation", gen)
	return true
}

func (a *acceptance) passes(ctx context.Context, videoID, candidate string) bool {
	info, err := a.s.Sabr.Token().Fresh(ctx, videoID, candidate)
	if err != nil {
		var te *sabr.TokenError
		if errors.As(err, &te) && videoID != referenceVideo {
			return a.passes(ctx, referenceVideo, candidate)
		}
		a.s.Log.Warn("youtube_session check", "videoId", videoID, "err", err)
		return false
	}
	ss := a.trial(info, videoID, checkAtMs)
	if ss == nil {
		return false
	}
	defer a.s.Sabr.Release(ss)
	for deadline := time.Now().Add(proofWait); time.Now().Before(deadline) && ctx.Err() == nil; ss.Wait(ctx, 250*time.Millisecond) {
		if ss.Protection() >= 2 {
			return false
		}
		if kind, _ := ss.Failure(); kind != "" {
			return kind == sabr.FailSessionChanged && videoID != referenceVideo && a.passes(ctx, referenceVideo, candidate)
		}
		if ss.Protection() == 1 && ss.Served() > 0 {
			return true
		}
	}
	return false
}

func smallestAVC(info *sabr.Info) *sabr.Format {
	var video *sabr.Format
	for i := range info.Formats {
		f := &info.Formats[i]
		if f.IsVideo() && strings.Contains(f.MimeType, "avc1") && (video == nil || f.Height < video.Height ||
			f.Height == video.Height && f.Bitrate < video.Bitrate) {
			video = f
		}
	}
	return video
}

func defaultVideo(info *sabr.Info) *sabr.Format {
	var best *sabr.Format
	for i := range info.Formats {
		f := &info.Formats[i]
		if !f.IsVideo() || f.Height > 1080 {
			continue
		}
		if best == nil || f.Height > best.Height || f.Height == best.Height && f.Bitrate > best.Bitrate {
			best = f
		}
	}
	return best
}

func (a *acceptance) trial(info *sabr.Info, videoID string, atMs int64) *sabr.Session {
	audio, video := info.SelectAudio(0, ""), smallestAVC(info)
	if audio == nil || video == nil {
		return nil
	}
	if !info.Broadcast && info.DurationMs > 0 {
		atMs = min(atMs, max(0, info.DurationMs-proofTailMs))
	}
	return a.s.Sabr.Create(info, videoID, sabr.ProbeUser, video, audio, atMs, false, 0)
}

func (a *acceptance) hunt(ctx context.Context, reason, last string) bool {
	a.candidateMu.Lock()
	defer a.candidateMu.Unlock()
	for try := 1; try <= a.tries && ctx.Err() == nil; try++ {
		generation, err := a.s.Sabr.Token().Candidate(ctx)
		if err == nil && a.passes(ctx, last, generation) {
			if err = a.s.Sabr.Token().Promote(ctx, generation); err == nil {
				a.s.Log.Info("youtube_session replaced", "reason", reason, "try", try, "generation", generation, "accepted", true)
				a.s.refusals.accepted()
				return true
			}
		}
		a.s.Log.Info("youtube_session replaced", "reason", reason, "try", try, "generation", generation, "accepted", false, "err", err)
		select {
		case <-ctx.Done():
			return false
		case <-time.After(a.gap):
		}
	}
	return false
}

func (s *Server) acceptanceStatus(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	httpx.JSON(w, http.StatusOK, map[string]any{"state": s.acceptance.State()})
}
