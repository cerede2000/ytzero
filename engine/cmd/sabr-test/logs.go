package main

import (
	"context"
	"log/slog"
	"net/http"
	"regexp"
	"slices"
	"strconv"
	"sync"
	"time"

	"typetype.dev/server/internal/httpx"
)

var (
	mediaURLRe = regexp.MustCompile(`(?i)(https?://[^/\s"']*(?:googlevideo|youtube)\.com)/[^\s"']*`)
	secretRe   = regexp.MustCompile(`(?i)\b(pot|po_token|potoken|streamingpot|visitordata|access_token|refresh_token)(["']?\s*[=:]\s*["']?)[^&\s"',}]+`)
)

// redact keeps signed media URLs and tokens out of the logs and of the error details.
func redact(v string) string {
	return secretRe.ReplaceAllString(mediaURLRe.ReplaceAllString(v, "$1/[masqué]"), "$1$2[masqué]")
}

type logAttr struct {
	Key   string `json:"key"`
	Value string `json:"value"`
}

type logEntry struct {
	Seq   int64     `json:"seq"`
	Time  time.Time `json:"time"`
	Level string    `json:"level"`
	Msg   string    `json:"msg"`
	Attrs []logAttr `json:"attrs"`
}

// logRing keeps the last entries for the page.
type logRing struct {
	mu      sync.Mutex
	entries []logEntry
	size    int
	seq     int64
}

func newLogRing(size int) *logRing { return &logRing{size: size} }

func (r *logRing) add(e logEntry) {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.seq++
	e.Seq = r.seq
	if len(r.entries) == r.size {
		r.entries = slices.Delete(r.entries, 0, 1)
	}
	r.entries = append(r.entries, e)
}

// after returns the entries past seq and the newest seq there is.
func (r *logRing) after(seq int64) ([]logEntry, int64) {
	r.mu.Lock()
	defer r.mu.Unlock()
	out := []logEntry{}
	for _, e := range r.entries {
		if e.Seq > seq {
			out = append(out, e)
		}
	}
	return out, r.seq
}

// ringHandler writes each record, redacted, to the next handler and to the ring.
type ringHandler struct {
	ring   *logRing
	next   slog.Handler
	attrs  []logAttr
	prefix string
}

func newRingHandler(ring *logRing, next slog.Handler) *ringHandler {
	return &ringHandler{ring: ring, next: next}
}

func (h *ringHandler) Enabled(ctx context.Context, l slog.Level) bool { return h.next.Enabled(ctx, l) }

func flatten(out []logAttr, prefix string, a slog.Attr) []logAttr {
	v := a.Value.Resolve()
	if v.Kind() == slog.KindGroup {
		if a.Key != "" {
			prefix += a.Key + "."
		}
		for _, g := range v.Group() {
			out = flatten(out, prefix, g)
		}
		return out
	}
	if a.Key == "" {
		return out
	}
	return append(out, logAttr{prefix + a.Key, redact(v.String())})
}

func (h *ringHandler) Handle(ctx context.Context, r slog.Record) error {
	attrs := slices.Clone(h.attrs)
	r.Attrs(func(a slog.Attr) bool {
		attrs = flatten(attrs, h.prefix, a)
		return true
	})
	msg := redact(r.Message)
	h.ring.add(logEntry{Time: r.Time, Level: r.Level.String(), Msg: msg, Attrs: append([]logAttr{}, attrs...)})
	out := slog.NewRecord(r.Time, r.Level, msg, r.PC)
	for _, a := range attrs {
		out.AddAttrs(slog.String(a.Key, a.Value))
	}
	return h.next.Handle(ctx, out)
}

// WithAttrs and WithGroup keep their state here: the next handler only ever sees flat, redacted attributes.
func (h *ringHandler) WithAttrs(as []slog.Attr) slog.Handler {
	c := *h
	c.attrs = slices.Clone(h.attrs)
	for _, a := range as {
		c.attrs = flatten(c.attrs, h.prefix, a)
	}
	return &c
}

func (h *ringHandler) WithGroup(name string) slog.Handler {
	if name == "" {
		return h
	}
	c := *h
	c.prefix += name + "."
	return &c
}

func (s *Server) logs(w http.ResponseWriter, r *http.Request) {
	after, _ := strconv.ParseInt(r.URL.Query().Get("after"), 10, 64)
	entries, last := s.ring.after(after)
	w.Header().Set("Cache-Control", "no-store")
	httpx.JSON(w, http.StatusOK, map[string]any{"entries": entries, "last": last})
}
