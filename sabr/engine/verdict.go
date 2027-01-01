package main

import (
	"net/http"
	"sync"
	"time"

	"typetype.dev/server/internal/sabr"
)

// YouTube judges an anonymous session when it is created and the verdict sticks. The engine remembers a refusal and
// keeps the session: playback goes back to the caller's own player, and a new session only comes from the token
// service's normal expiry or a crash.
const (
	refusalHold = 30 * time.Minute
	// trialGrace keeps other playbacks away while the one allowed after the hold is judged.
	trialGrace = time.Minute

	reasonPending = "sabr_attestation_pending"
	reasonRefused = "sabr_upstream_refused"

	codeSessionRefused = "sabr_session_refused"
	textSessionRefused = "YouTube refused this playback session"
)

type refusal struct {
	Generation string    `json:"generation"`
	RefusedAt  time.Time `json:"refusedAt"`
	Reason     string    `json:"reason"`
}

type verdict struct {
	mu         sync.Mutex
	now        func() time.Time
	generation string
	current    *refusal
	trialUntil time.Time
}

// observe notes the token service's current generation and reports whether the session changed, which drops the
// verdict of the old one. An unknown generation changes nothing.
func (v *verdict) observe(generation string) bool {
	if generation == "" {
		return false
	}
	v.mu.Lock()
	defer v.mu.Unlock()
	changed := v.generation != "" && v.generation != generation
	v.generation = generation
	if v.current != nil && v.current.Generation != generation {
		v.current, changed = nil, true
	}
	return changed
}

// mark records a refusal of generation and reports whether it is news. Further refusals during the hold do not
// extend it, and a session already replaced is not held against the current one.
func (v *verdict) mark(generation, reason string) bool {
	if generation == "" {
		return false
	}
	v.mu.Lock()
	defer v.mu.Unlock()
	if v.generation != "" && v.generation != generation {
		return false
	}
	now := v.now()
	if c := v.current; c != nil && c.Generation == generation && now.Sub(c.RefusedAt) < refusalHold {
		return false
	}
	v.current, v.trialUntil = &refusal{generation, now, reason}, time.Time{}
	return true
}

// blocks reports whether playback with generation is refused without asking YouTube. Past the hold, a caller with
// trial set claims the one playback that tries the same session again.
func (v *verdict) blocks(generation string, trial bool) bool {
	v.mu.Lock()
	defer v.mu.Unlock()
	if v.current == nil || v.current.Generation != generation {
		return false
	}
	now := v.now()
	if now.Sub(v.current.RefusedAt) < refusalHold {
		return true
	}
	if !v.trialUntil.IsZero() {
		return now.Before(v.trialUntil)
	}
	if trial {
		v.trialUntil = now.Add(trialGrace)
	}
	return false
}

func (v *verdict) snapshot() *refusal {
	v.mu.Lock()
	defer v.mu.Unlock()
	if v.current == nil {
		return nil
	}
	c := *v.current
	return &c
}

// observe drops the cached playback infos of a replaced session, so that none of them is held against the new one.
func (s *Server) observe(generation string) {
	if s.verdict.observe(generation) {
		s.Sabr.Token().Forget()
	}
}

// remember notes under which generation a playback session was opened, and drops the sessions the store let go.
func (s *Server) remember(ss *sabr.Session, generation string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for id := range s.generations {
		if s.Sabr.Lookup(id) == nil {
			delete(s.generations, id)
		}
	}
	s.generations[ss.ID] = generation
}

func (s *Server) generationOf(ss *sabr.Session) string {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.generations[ss.ID]
}

func (s *Server) release(ss *sabr.Session) {
	s.Sabr.Release(ss)
	s.mu.Lock()
	defer s.mu.Unlock()
	delete(s.generations, ss.ID)
}

// markRefused records what YouTube said of the session of generation. The session is kept: a refusal never asks
// for another one.
func (s *Server) markRefused(reason, videoID, generation string) {
	s.observe(s.generation())
	if s.verdict.mark(generation, reason) {
		s.Log.Warn("sabr session refused", "reason", reason, "videoId", videoID, "generation", generation)
	}
}

// gate answers the refusal of the current session at once and reports whether it did, with the generation it read.
func (s *Server) gate(w http.ResponseWriter, r *http.Request, trial bool) (string, bool) {
	generation := s.generation()
	s.observe(generation)
	if !s.verdict.blocks(generation, trial) {
		return generation, false
	}
	sessionRefused(w, r)
	return generation, true
}
