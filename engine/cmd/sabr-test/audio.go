// Audio-only HLS: serves SABR audio segments as a native HLS manifest so iOS plays in the background.
// Uses the same Index/PullMedia pipeline as TypeType's sabr_manifest.go.

package main

import (
	"fmt"
	"net/http"
	"strconv"
	"time"
)

const (
	audioIndexWait   = 15 * time.Second
	audioInitWait    = 20 * time.Second
	audioSegmentWait = 60 * time.Second
)

// audioManifest generates a VOD HLS manifest using the SABR session's segment index (same as TypeType's
// writeMediaPlaylist). Segments start at seq 1. An optional ?pos= skips segments before the current
// playback position so the HLS player only requests segments SABR has in cache.
func (s *Server) audioManifest(w http.ResponseWriter, r *http.Request) {
	ss := s.Sabr.Lookup(r.PathValue("sessionId"))
	if ss == nil {
		plain(w, r, http.StatusNotFound, "No active SABR playback session")
		return
	}
	index := ss.Index(r.Context(), ss.Audio.Itag, audioIndexWait)
	if len(index) == 0 {
		plain(w, r, http.StatusServiceUnavailable, "Segment index not yet available")
		return
	}

	// Compute target duration (max segment duration, rounded up).
	var target int64 = 1
	for _, t := range index {
		if d := (t.DurMs + 999) / 1000; d > target {
			target = d
		}
	}

	// Find the first segment to include based on the playback position.
	startSeg := 0
	if v := r.URL.Query().Get("pos"); v != "" {
		if posMs, err := strconv.ParseFloat(v, 64); err == nil && posMs > 0 {
			posMillis := int64(posMs * 1000)
			var elapsed int64
			for i, t := range index {
				if elapsed+t.DurMs > posMillis {
					startSeg = i
					break
				}
				elapsed += t.DurMs
			}
		}
	}

	// Build the VOD manifest. Seq numbers are 1-based to match PullMedia's expectation.
	var m string
	m += "#EXTM3U\n"
	m += "#EXT-X-VERSION:7\n"
	m += fmt.Sprintf("#EXT-X-TARGETDURATION:%d\n", target)
	m += fmt.Sprintf("#EXT-X-MEDIA-SEQUENCE:%d\n", startSeg+1)
	m += "#EXT-X-PLAYLIST-TYPE:VOD\n"
	m += "#EXT-X-INDEPENDENT-SEGMENTS\n"
	m += "#EXT-X-MAP:URI=\"init\"\n"
	for i := startSeg; i < len(index); i++ {
		t := index[i]
		m += fmt.Sprintf("#EXTINF:%d.%03d,\n", t.DurMs/1000, t.DurMs%1000)
		m += fmt.Sprintf("seg/%d\n", i+1)
	}
	m += "#EXT-X-ENDLIST\n"

	w.Header().Set("Content-Type", "application/vnd.apple.mpegurl")
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Content-Length", strconv.Itoa(len(m)))
	w.WriteHeader(http.StatusOK)
	w.Write([]byte(m))
}

// audioInit serves the raw audio initialization segment from the SABR session.
func (s *Server) audioInit(w http.ResponseWriter, r *http.Request) {
	ss := s.Sabr.Lookup(r.PathValue("sessionId"))
	if ss == nil {
		plain(w, r, http.StatusNotFound, "No active SABR playback session")
		return
	}
	data, ok := ss.Init(r.Context(), ss.Audio.Itag, audioInitWait)
	if !ok {
		plain(w, r, http.StatusServiceUnavailable, "Audio init segment unavailable")
		return
	}
	writeMedia(w, r, "audio/mp4", data)
}

// audioSegment serves a single audio media segment. Uses PullMedia (like TypeType's legacyMedia) which
// moves the session's position to match the HLS player's progress and waits up to 60s for the segment.
func (s *Server) audioSegment(w http.ResponseWriter, r *http.Request) {
	ss := s.Sabr.Lookup(r.PathValue("sessionId"))
	if ss == nil {
		plain(w, r, http.StatusNotFound, "No active SABR playback session")
		return
	}
	seq, err := strconv.Atoi(r.PathValue("seq"))
	if err != nil || seq < 1 {
		plain(w, r, http.StatusBadRequest, "Invalid segment sequence number")
		return
	}
	seg, ok := ss.PullMedia(r.Context(), ss.Audio.Itag, seq, audioSegmentWait)
	if !ok {
		plain(w, r, http.StatusNotFound, "Segment not available")
		return
	}
	defer seg.Release()
	writeMedia(w, r, "audio/mp4", seg.Data())
}
