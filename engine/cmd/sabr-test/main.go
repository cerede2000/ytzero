// Command sabr-test plays one YouTube video through the TypeType SABR engine. It is compiled inside the
// TypeType-Server module (AGPL-3.0) because it imports its internal packages.
package main

import (
	"context"
	"errors"
	"io"
	"log/slog"
	"net"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"typetype.dev/server/internal/config"
	"typetype.dev/server/internal/sabr"
)

// Server holds what the handlers share.
type Server struct {
	Log        *slog.Logger
	Sabr       *sabr.Store
	ring       *logRing
	tokenURL   string
	webDir     string
	cgroup     string
	acceptance *acceptance
	pool       *identityPool
	probe      *http.Client
	started    time.Time
	refusals   *refusals
	sponsor    *sponsorBlock
	deArrow    *dearrow
}

func env(key, def string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return def
}

func newServer(tokenURL, webDir string, out io.Writer) *Server {
	ring := newLogRing(500)
	log := slog.New(newRingHandler(ring, slog.NewTextHandler(out, &slog.HandlerOptions{Level: slog.LevelInfo})))
	s := &Server{Log: log, ring: ring, tokenURL: strings.TrimRight(tokenURL, "/"), webDir: webDir, cgroup: "/sys/fs/cgroup",
		probe: &http.Client{Timeout: 3 * time.Second}, started: time.Now(),
		Sabr: sabr.NewStore(sabr.Options{TokenURL: tokenURL, Idle: time.Minute, BudgetBytes: config.SessionBudget()})}
	s.Sabr.SetOnFirstRound(func(videoID string, t sabr.RoundTiming) {
		log.Info("sabr_first_round", "videoId", videoID, "round", t.Round, "reused", t.Reused, "connMs", t.ConnMs, "tlsMs", t.TLSMs, "firstByteMs", t.FirstByteMs,
			"doneMs", t.DoneMs, "media", t.Media, "backoffMs", t.BackoffMs, "reload", t.Reload, "fallback", t.Fallback)
	})
	s.startAcceptance()
	s.pool = newIdentityPool(s)
	go s.pool.start()
	s.refusals = newRefusals()
	s.sponsor = newSponsorBlock(s.Log)
	s.deArrow = newDeArrow()
	go s.logSabrMemory()
	return s
}

func (s *Server) routes() http.Handler {
	mux := http.NewServeMux()
	s.sabrRoutes(mux)
	mux.HandleFunc("GET /api/audio/{sessionId}/manifest.m3u8", s.audioManifest)
	mux.HandleFunc("GET /api/audio/{sessionId}/init", s.audioInit)
	mux.HandleFunc("GET /api/audio/{sessionId}/seg/{seq}", s.audioSegment)
	mux.HandleFunc("GET /api/sabr/playback/{sessionId}/manifest", s.sabrManifest)
	mux.HandleFunc("POST /api/sabr/playback/{sessionId}/manifest", s.playbackManifest)
	mux.HandleFunc("GET /api/sponsorblock", s.sponsorblockHandler)
	mux.HandleFunc("GET /api/dearrow", s.dearrowBranding)
	mux.HandleFunc("GET /api/dearrow/thumbnail", s.dearrowThumbnail)
	mux.HandleFunc("GET /api/acceptance", s.acceptanceStatus)
	mux.HandleFunc("POST /api/auth/start", authStartHandler)
	mux.HandleFunc("GET /api/auth/poll", authPollHandler)
	mux.HandleFunc("GET /api/auth/status", authStatusHandler)
	mux.HandleFunc("POST /api/auth/logout", authLogoutHandler)
	mux.HandleFunc("GET /api/video", s.video)
	mux.HandleFunc("GET /api/search", s.searchHandler)
	mux.HandleFunc("GET /api/suggestions", s.suggestionsHandler)
	mux.HandleFunc("GET /api/subtitles", s.subtitles)
	mux.HandleFunc("GET /api/status", s.status)
	mux.HandleFunc("GET /api/logs", s.logs)
	mux.HandleFunc("GET /healthz", s.healthz)
	files := http.FileServer(http.Dir(s.webDir))
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-cache")
		files.ServeHTTP(w, r)
	})
	return mux
}

func main() {
	s := newServer(env("TOKEN_URL", "http://127.0.0.1:8081"), env("WEB_DIR", "/app/web"), os.Stdout)
	if err := s.run(env("PORT", "8090")); err != nil {
		s.Log.Error("server stopped", "err", err)
		os.Exit(1)
	}
}

// run serves until SIGTERM. No recover middleware: followMedia cuts a reply with http.ErrAbortHandler on purpose,
// which net/http handles itself.
func (s *Server) run(port string) error {
	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()
	ln, err := net.Listen("tcp", ":"+port)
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
	// Under the ten seconds Docker gives a container to stop.
	shutdown, cancel := context.WithTimeout(context.Background(), 8*time.Second)
	defer cancel()
	return hs.Shutdown(shutdown)
}
