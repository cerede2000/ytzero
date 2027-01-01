package main

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"time"

	"typetype.dev/server/internal/httpx"
)

type engineStatus struct {
	Sessions       int    `json:"sessions"`
	Asleep         int    `json:"asleep"`
	SessionBytes   int64  `json:"sessionBytes"`
	MappedBytes    int64  `json:"mappedBytes"`
	SpareBytes     int64  `json:"spareBytes"`
	HeapInuseBytes uint64 `json:"heapInuseBytes"`
}

// containerStatus is what the cgroup measured; a value that cannot be read is null, never 0.
type containerStatus struct {
	MemoryBytes     *int64 `json:"memoryBytes"`
	MemoryAnonBytes *int64 `json:"memoryAnonBytes"`
	CPUUsec         *int64 `json:"cpuUsec"`
	CPUs            int    `json:"cpus"`
}

// tokenGet reads one page of the token service; it answers /ready with 503 while it prepares.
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

// statKey reads "key value" from a cgroup file, or the whole file as a number when key is empty.
func statKey(path, key string) *int64 {
	b, err := os.ReadFile(path)
	if err != nil {
		return nil
	}
	for line := range strings.Lines(string(b)) {
		f := strings.Fields(line)
		var v string
		switch {
		case key == "" && len(f) == 1:
			v = f[0]
		case key != "" && len(f) == 2 && f[0] == key:
			v = f[1]
		default:
			continue
		}
		if n, err := strconv.ParseInt(v, 10, 64); err == nil {
			return &n
		}
	}
	return nil
}

func (s *Server) status(w http.ResponseWriter, r *http.Request) {
	token := json.RawMessage(`{"status":"unreachable"}`)
	if _, b, err := s.tokenGet(r.Context(), "/ready"); err == nil && json.Valid(b) {
		token = b
	}
	m := s.Sabr.MemoryStats()
	var heap runtime.MemStats
	runtime.ReadMemStats(&heap)
	w.Header().Set("Cache-Control", "no-store")
	httpx.JSON(w, http.StatusOK, map[string]any{
		"token": token,
		"engine": engineStatus{Sessions: m.Sessions, Asleep: m.Asleep, SessionBytes: m.SessionBytes, MappedBytes: m.MappedBytes,
			SpareBytes: m.SpareBytes, HeapInuseBytes: heap.HeapInuse},
		"container": containerStatus{
			MemoryBytes:     statKey(filepath.Join(s.cgroup, "memory.current"), ""),
			MemoryAnonBytes: statKey(filepath.Join(s.cgroup, "memory.stat"), "anon"),
			CPUUsec:         statKey(filepath.Join(s.cgroup, "cpu.stat"), "usage_usec"),
			CPUs:            runtime.NumCPU(),
		},
		"uptimeMs":   time.Since(s.started).Milliseconds(),
		"acceptance": map[string]any{"state": s.acceptance.State()},
		"pool":       s.pool.status(),
		"auth":       authBrief(),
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
