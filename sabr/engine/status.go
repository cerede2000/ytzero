package main

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"time"

	"typetype.dev/server/internal/httpx"
)

type engineStatus struct {
	Sessions     int   `json:"sessions"`
	Asleep       int   `json:"asleep"`
	SessionBytes int64 `json:"sessionBytes"`
}

// tokenGet reads one page of the token service.
func (s *Server) tokenGet(ctx context.Context, path string) (int, []byte, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, s.tokenURL+path, nil)
	if err != nil {
		return 0, nil, err
	}
	res, err := s.probe.Do(req)
	if err != nil {
		return 0, nil, err
	}
	defer res.Body.Close()
	b, err := io.ReadAll(io.LimitReader(res.Body, 1<<16))
	return res.StatusCode, b, err
}

// readiness reads /ready: the session's generation, and whether the web session and its browser can serve. The
// answer's status also waits for the TV token, which this engine never asks for.
func readiness(body []byte) (generation string, ready bool) {
	var answer struct {
		BrowserConnected bool `json:"browserConnected"`
		Web              struct {
			Ready      bool   `json:"ready"`
			Generation string `json:"generation"`
		} `json:"web"`
	}
	if json.Unmarshal(body, &answer) != nil {
		return "", false
	}
	return answer.Web.Generation, answer.BrowserConnected && answer.Web.Ready
}

// generation is the token service's current session generation, empty when it cannot be read.
func (s *Server) generation() string {
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	_, body, err := s.tokenGet(ctx, "/ready")
	if err != nil {
		return ""
	}
	generation, _ := readiness(body)
	return generation
}

func (s *Server) status(w http.ResponseWriter, r *http.Request) {
	token := json.RawMessage(`{"status":"unreachable"}`)
	state, generation := "starting", ""
	if _, b, err := s.tokenGet(r.Context(), "/ready"); err == nil && json.Valid(b) {
		var ready bool
		token = b
		if generation, ready = readiness(b); ready {
			state = "ready"
		}
	}
	s.observe(generation)
	if state == "ready" && s.verdict.blocks(generation, false) {
		state = "refused"
	}
	m := s.Sabr.MemoryStats()
	w.Header().Set("Cache-Control", "no-store")
	httpx.JSON(w, http.StatusOK, map[string]any{
		"state":   state,
		"token":   token,
		"engine":  engineStatus{Sessions: m.Sessions, Asleep: m.Asleep, SessionBytes: m.SessionBytes},
		"verdict": s.verdict.snapshot(),
	})
}

func (s *Server) healthz(w http.ResponseWriter, r *http.Request) {
	code, b, err := s.tokenGet(r.Context(), "/health")
	var body struct {
		Status string `json:"status"`
	}
	if err != nil || code != http.StatusOK || json.Unmarshal(b, &body) != nil || body.Status != "ok" {
		httpx.JSON(w, http.StatusServiceUnavailable, map[string]string{"status": "token_unavailable"})
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]string{"status": "ok"})
}
