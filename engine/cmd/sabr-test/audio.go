// Audio-only HLS: serves the same SABR segments as a native HLS manifest so iOS plays in the background.

package main

import (
	"fmt"
	"math"
	"net/http"
	"strconv"
	"time"

	"typetype.dev/server/internal/mp4"
)

// audioManifest generates a VOD HLS manifest from the SABR session's audio init segment SIDX.
func (s *Server) audioManifest(w http.ResponseWriter, r *http.Request) {
	ss := s.Sabr.Lookup(r.PathValue("sessionId"))
	if ss == nil {
		plain(w, r, http.StatusNotFound, "No active SABR playback session")
		return
	}
	initData, ok := ss.Init(r.Context(), ss.Audio.Itag, 2*time.Second)
	if !ok {
		plain(w, r, http.StatusServiceUnavailable, "Audio init segment unavailable")
		return
	}
	sidxOffset := mp4.FindSidx(initData)
	if sidxOffset < 0 {
		plain(w, r, http.StatusUnprocessableEntity, "No SIDX in audio init segment")
		return
	}
	sidx, ok := mp4.ReadSidx(initData, sidxOffset)
	if !ok || len(sidx.Parts) == 0 {
		plain(w, r, http.StatusUnprocessableEntity, "Cannot parse SIDX in audio init segment")
		return
	}

	// Compute target duration (max segment duration, rounded up).
	var maxDur float64
	for _, p := range sidx.Parts {
		dur := float64(p.Ticks) / float64(sidx.Timescale)
		if dur > maxDur {
			maxDur = dur
		}
	}
	targetDuration := int(math.Ceil(maxDur))
	if targetDuration < 1 {
		targetDuration = 1
	}

	// Find the first segment to include: the one that contains the current position.
	var startSeg int
	if v := r.URL.Query().Get("pos"); v != "" {
		if posSeconds, err := strconv.ParseFloat(v, 64); err == nil && posSeconds > 0 {
			var elapsed float64
			for i, p := range sidx.Parts {
				dur := float64(p.Ticks) / float64(sidx.Timescale)
				if elapsed+dur > posSeconds {
					startSeg = i
					break
				}
				elapsed += dur
			}
		}
	}

	// Build the manifest starting from startSeg so the HLS player only asks for segments SABR has.
	m := "#EXTM3U\n"
	m += "#EXT-X-VERSION:7\n"
	m += fmt.Sprintf("#EXT-X-TARGETDURATION:%d\n", targetDuration)
	m += "#EXT-X-PLAYLIST-TYPE:VOD\n"
	m += "#EXT-X-INDEPENDENT-SEGMENTS\n"
	m += fmt.Sprintf("#EXT-X-MEDIA-SEQUENCE:%d\n", startSeg)
	m += "#EXT-X-MAP:URI=\"init\"\n"
	for i := startSeg; i < len(sidx.Parts); i++ {
		dur := float64(sidx.Parts[i].Ticks) / float64(sidx.Timescale)
		m += fmt.Sprintf("#EXTINF:%.6f,\n", dur)
		m += fmt.Sprintf("seg/%d\n", i)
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
	data, ok := ss.Init(r.Context(), ss.Audio.Itag, 2*time.Second)
	if !ok {
		plain(w, r, http.StatusServiceUnavailable, "Audio init segment unavailable")
		return
	}
	writeMedia(w, r, "audio/mp4", data)
}

// audioSegment serves a single audio media segment from the SABR session.
func (s *Server) audioSegment(w http.ResponseWriter, r *http.Request) {
	ss := s.Sabr.Lookup(r.PathValue("sessionId"))
	if ss == nil {
		plain(w, r, http.StatusNotFound, "No active SABR playback session")
		return
	}
	seq, err := strconv.Atoi(r.PathValue("seq"))
	if err != nil {
		plain(w, r, http.StatusBadRequest, "Invalid segment sequence number")
		return
	}
	seg, ok := ss.Media(r.Context(), ss.Audio.Itag, seq, 15*time.Second)
	if !ok {
		plain(w, r, http.StatusServiceUnavailable, "Audio segment unavailable")
		return
	}
	defer seg.Release()
	writeMedia(w, r, "audio/mp4", seg.Data())
}
