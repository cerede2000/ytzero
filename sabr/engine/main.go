// Command ytzero-sabr is the TypeType SABR engine YT Zero runs on loopback for anonymous playback. It is compiled
// inside the TypeType-Server module because it imports its internal packages.
//
// Adapted from TypeType-Server, licensed under AGPL-3.0.
package main

import (
	"context"
	"errors"
	"io"
	"log/slog"
	"net"
	"net/http"
	"os"
	"os/exec"
	"os/signal"
	"strings"
	"sync"
	"syscall"
	"time"

	"typetype.dev/server/internal/config"
	"typetype.dev/server/internal/sabr"
)

// Server holds what the handlers share.
type Server struct {
	Log      *slog.Logger
	Sabr     *sabr.Store
	tokenURL string
	probe    *http.Client
	verdict  verdict
	sponsor  *sponsorBlock
	dlSem    chan struct{}

	// generations holds the token generation each playback session was opened with, by session id.
	mu          sync.Mutex
	generations map[string]string
}

func env(key, def string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return def
}

func newServer(tokenURL string, out io.Writer) *Server {
	log := newLogger(out)
	s := &Server{Log: log, tokenURL: strings.TrimRight(tokenURL, "/"), probe: &http.Client{Timeout: 3 * time.Second},
		verdict: verdict{now: time.Now}, generations: map[string]string{}, sponsor: newSponsorBlock(), dlSem: make(chan struct{}, 2),
		Sabr: sabr.NewStore(sabr.Options{TokenURL: tokenURL, Idle: time.Minute, BudgetBytes: config.SessionBudget()})}
	s.Sabr.SetOnFirstRound(func(videoID string, t sabr.RoundTiming) {
		log.Info("sabr_first_round", "videoId", videoID, "round", t.Round, "reused", t.Reused, "connMs", t.ConnMs, "tlsMs", t.TLSMs, "firstByteMs", t.FirstByteMs,
			"doneMs", t.DoneMs, "media", t.Media, "backoffMs", t.BackoffMs, "reload", t.Reload, "fallback", t.Fallback)
	})
	if _, err := exec.LookPath("ffmpeg"); err != nil {
		log.Warn("ffmpeg not found, download endpoints will fail")
	}
	return s
}

func (s *Server) routes() http.Handler {
	mux := http.NewServeMux()
	s.sabrRoutes(mux)
	mux.HandleFunc("GET /api/video", s.video)
	mux.HandleFunc("GET /api/sponsorblock", s.sponsorblockHandler)
	mux.HandleFunc("GET /api/download/formats", s.downloadFormats)
	mux.HandleFunc("GET /api/download/video", s.downloadVideo)
	mux.HandleFunc("GET /api/status", s.status)
	mux.HandleFunc("GET /healthz", s.healthz)
	return mux
}

func main() {
	s := newServer(env("TOKEN_URL", "http://127.0.0.1:8081"), os.Stdout)
	if err := s.run(env("SABR_ENGINE_PORT", "8091")); err != nil {
		s.Log.Error("server stopped", "err", err)
		os.Exit(1)
	}
}

// run serves on loopback until SIGTERM. No recover middleware: followMedia cuts a reply with http.ErrAbortHandler
// on purpose, which net/http handles itself.
func (s *Server) run(port string) error {
	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()
	ln, err := net.Listen("tcp", net.JoinHostPort("127.0.0.1", port))
	if err != nil {
		return err
	}
	hs := &http.Server{Handler: s.routes(), ReadHeaderTimeout: 10 * time.Second, MaxHeaderBytes: 64 << 10, IdleTimeout: 2 * time.Minute}
	errc := make(chan error, 1)
	go func() { errc <- hs.Serve(ln) }()
	s.Log.Info("ready", "port", port)
	select {
	case err := <-errc:
		if !errors.Is(err, http.ErrServerClosed) {
			return err
		}
	case <-ctx.Done():
	}
	// The supervisor kills what is left after its own grace period.
	shutdown, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	return hs.Shutdown(shutdown)
}
