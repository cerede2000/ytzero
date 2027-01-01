// Adapted from TypeType-Server (internal/api/sponsorblock.go), licensed under AGPL-3.0.
// The Redis cache is replaced by one in memory.

package main

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"net/url"
	"sync"
	"time"

	"typetype.dev/server/internal/httpx"
)

type sponsorSegment struct {
	StartTime float64 `json:"startTime"`
	EndTime   float64 `json:"endTime"`
	Category  string  `json:"category"`
	Action    string  `json:"action"`
	UUID      string  `json:"uuid,omitempty"`
}

type sponsorResult struct {
	segments  []sponsorSegment
	available bool
}

const (
	sponsorAPI      = "https://sponsor.ajay.app/api/"
	sponsorWait     = 2 * time.Second
	sponsorTimeout  = 15 * time.Second
	sponsorTTL      = 6 * time.Hour
	sponsorCooldown = time.Minute
)

var sponsorCategories = `["sponsor","intro","outro","interaction","poi_highlight","selfpromo","music_offtopic","preview","filler"]`

// sponsorBlock asks SponsorBlock by the first four hex digits of the id's SHA-256, so the API never learns which
// video plays. Answers are cached six hours; a slow API stops delaying the caller after two seconds and still fills
// the cache; a failure pauses the API for a minute.
type sponsorBlock struct {
	client *http.Client
	mu     sync.Mutex
	until  time.Time
	cache  sync.Map // video id -> sponsorEntry
	log    *slog.Logger
}

type sponsorEntry struct {
	segments []sponsorSegment
	at       time.Time
}

func newSponsorBlock(log *slog.Logger) *sponsorBlock {
	return &sponsorBlock{client: &http.Client{Timeout: sponsorTimeout}, log: log}
}

func (sb *sponsorBlock) segments(ctx context.Context, id string) sponsorResult {
	if v, ok := sb.cache.Load(id); ok {
		if e := v.(sponsorEntry); time.Since(e.at) < sponsorTTL {
			return sponsorResult{segments: e.segments, available: true}
		}
	}
	sb.mu.Lock()
	paused := time.Now().Before(sb.until)
	sb.mu.Unlock()
	if paused {
		return sponsorResult{segments: []sponsorSegment{}}
	}
	done := make(chan sponsorResult, 1)
	go func() {
		bg, cancel := context.WithTimeout(context.Background(), sponsorTimeout)
		defer cancel()
		segs, err := sb.fetch(bg, id)
		if err != nil {
			if sb.log != nil {
				sb.log.Warn("sponsorblock unavailable", "videoId", id, "err", err)
			}
			sb.mu.Lock()
			sb.until = time.Now().Add(sponsorCooldown)
			sb.mu.Unlock()
			done <- sponsorResult{segments: []sponsorSegment{}}
			return
		}
		sb.remember(id, segs)
		done <- sponsorResult{segments: segs, available: true}
	}()
	select {
	case r := <-done:
		return r
	case <-time.After(sponsorWait):
		return sponsorResult{segments: []sponsorSegment{}}
	case <-ctx.Done():
		return sponsorResult{segments: []sponsorSegment{}}
	}
}

// remember stores an answer and drops the expired ones, so the map does not grow for ever.
func (sb *sponsorBlock) remember(id string, segs []sponsorSegment) {
	sb.cache.Range(func(k, v any) bool {
		if time.Since(v.(sponsorEntry).at) >= sponsorTTL {
			sb.cache.Delete(k)
		}
		return true
	})
	sb.cache.Store(id, sponsorEntry{segments: segs, at: time.Now()})
}

// sponsorblockHandler is the HTTP endpoint for the frontend to fetch sponsor segments separately.
func (s *Server) sponsorblockHandler(w http.ResponseWriter, r *http.Request) {
	id := r.URL.Query().Get("videoId")
	if !videoIDRe.MatchString(id) {
		plain(w, r, http.StatusBadRequest, "Invalid videoId")
		return
	}
	res := s.sponsor.segments(r.Context(), id)
	w.Header().Set("Cache-Control", "public, max-age=21600")
	httpx.JSON(w, http.StatusOK, map[string]any{"segments": res.segments, "available": res.available})
}

func (sb *sponsorBlock) fetch(ctx context.Context, id string) ([]sponsorSegment, error) {
	sum := sha256.Sum256([]byte(id))
	u := sponsorAPI + "skipSegments/" + hex.EncodeToString(sum[:])[:4] + "?categories=" + url.QueryEscape(sponsorCategories) +
		"&actionTypes=" + url.QueryEscape(`["skip","poi"]`) + "&userAgent=Mozilla/5.0"
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, u, nil)
	if err != nil {
		return nil, err
	}
	res, err := sb.client.Do(req)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	segs := []sponsorSegment{}
	if res.StatusCode == http.StatusNotFound {
		return segs, nil
	}
	if res.StatusCode != http.StatusOK {
		return nil, errors.New("sponsorblock HTTP " + res.Status + " retry-after " + res.Header.Get("Retry-After"))
	}
	var videos []struct {
		VideoID  string `json:"videoID"`
		Segments []struct {
			Segment  []float64 `json:"segment"`
			Category string    `json:"category"`
			Action   string    `json:"actionType"`
			UUID     string    `json:"UUID"`
		} `json:"segments"`
	}
	body, err := io.ReadAll(io.LimitReader(res.Body, 4<<20))
	if err != nil {
		return nil, err
	}
	if err := json.Unmarshal(body, &videos); err != nil {
		return nil, err
	}
	for _, v := range videos {
		if v.VideoID != id {
			continue
		}
		for _, s := range v.Segments {
			if len(s.Segment) < 2 {
				continue
			}
			segs = append(segs, sponsorSegment{StartTime: s.Segment[0] * 1000, EndTime: s.Segment[1] * 1000, Category: s.Category,
				Action: s.Action, UUID: s.UUID})
		}
	}
	return segs, nil
}
