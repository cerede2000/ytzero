package main

import (
	"cmp"
	"context"
	"errors"
	"net/http"
	"regexp"
	"slices"
	"strings"
	"time"

	"typetype.dev/server/internal/httpx"
	"typetype.dev/server/internal/sabr"
)

const videoInfoTimeout = 20 * time.Second

var videoIDRe = regexp.MustCompile(`^[A-Za-z0-9_-]{11}$`)

type apiError struct {
	Error  string `json:"error"`
	Code   string `json:"code"`
	Detail string `json:"detail"`
}

func writeAPIError(w http.ResponseWriter, status int, code, msg, detail string) {
	httpx.JSON(w, status, apiError{Error: msg, Code: code, Detail: redact(detail)})
}

func sessionRefused(w http.ResponseWriter, r *http.Request) {
	writeAPIError(w, http.StatusUnprocessableEntity, codeSessionRefused, textSessionRefused, "")
}

// botRefusal is YouTube's verdict on the session itself, not on the video.
func botRefusal(p *sabr.Refusal) bool {
	return p.Status == "LOGIN_REQUIRED" && strings.Contains(strings.ToLower(p.Reason), "not a bot")
}

// writeInfoError says why the token service gave no session.
func (s *Server) writeInfoError(w http.ResponseWriter, r *http.Request, videoID, generation string, err error) {
	var te *sabr.TokenError
	if errors.As(err, &te) && te.Refusal != nil {
		p := te.Refusal
		if botRefusal(p) {
			if generation == "" {
				generation = s.generation()
			}
			s.markRefused(reasonRefused, videoID, generation)
			sessionRefused(w, r)
			return
		}
		detail := p.Status
		for _, v := range []string{p.Reason, p.Subreason} {
			if v != "" {
				detail += " : " + v
			}
		}
		writeAPIError(w, http.StatusUnprocessableEntity, "youtube_refused", "YouTube refuses to play this video", detail)
		return
	}
	if errors.Is(r.Context().Err(), context.Canceled) {
		w.WriteHeader(httpx.ClientClosedRequest)
		return
	}
	if errors.Is(err, context.DeadlineExceeded) {
		writeAPIError(w, http.StatusGatewayTimeout, "token_timeout", "The token service did not answer in time", err.Error())
		return
	}
	writeAPIError(w, http.StatusBadGateway, "token_failed", "Could not open a YouTube session", err.Error())
}

type videoFormat struct {
	Itag         int    `json:"itag"`
	MimeType     string `json:"mimeType"`
	QualityLabel string `json:"qualityLabel"`
	Width        int    `json:"width"`
	Height       int    `json:"height"`
	Bitrate      int64  `json:"bitrate"`
	HDR          bool   `json:"hdr"`
}

type audioFormat struct {
	Itag      int     `json:"itag"`
	MimeType  string  `json:"mimeType"`
	Bitrate   int64   `json:"bitrate"`
	TrackID   *string `json:"trackId"`
	TrackName string  `json:"trackName"`
	Original  bool    `json:"original"`
	DRC       bool    `json:"drc"`
}

type videoResponse struct {
	VideoID             string        `json:"videoId"`
	Title               string        `json:"title"`
	Author              string        `json:"author"`
	DurationMs          int64         `json:"durationMs"`
	ThumbnailURL        string        `json:"thumbnailUrl"`
	IsLive              bool          `json:"isLive"`
	InfoMs              int64         `json:"infoMs"`
	Video               []videoFormat `json:"video"`
	Audio               []audioFormat `json:"audio"`
	DefaultAudioItag    *int          `json:"defaultAudioItag"`
	DefaultAudioTrackID *string       `json:"defaultAudioTrackId"`
}

func (s *Server) video(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	id := r.URL.Query().Get("id")
	if !videoIDRe.MatchString(id) {
		writeAPIError(w, http.StatusBadRequest, "bad_request", "Invalid video id", "")
		return
	}
	generation, refused := s.gate(w, r, false)
	if refused {
		return
	}
	began := time.Now()
	ctx, cancel := context.WithTimeout(r.Context(), videoInfoTimeout)
	info, err := s.Sabr.Token().Info(ctx, id)
	cancel()
	took := time.Since(began).Milliseconds()
	if err != nil {
		s.Log.Warn("video info", "videoId", id, "infoMs", took, "err", err)
		s.writeInfoError(w, r, id, generation, err)
		return
	}
	resp := videoResponse{VideoID: id, Title: cmp.Or(info.Meta.Title, info.Title), Author: info.Meta.Author,
		DurationMs: info.DurationMs, ThumbnailURL: info.Meta.ThumbnailURL, IsLive: info.RunningLive(), InfoMs: took,
		Video: []videoFormat{}, Audio: []audioFormat{}}
	for i := range info.Formats {
		f := &info.Formats[i]
		switch {
		case f.IsVideo():
			resp.Video = append(resp.Video, videoFormat{Itag: f.Itag, MimeType: f.MimeType, QualityLabel: f.QualityLabel,
				Width: f.Width, Height: f.Height, Bitrate: f.Bitrate, HDR: f.IsHDR()})
		case f.IsAudio():
			a := audioFormat{Itag: f.Itag, MimeType: f.MimeType, Bitrate: f.Bitrate, TrackID: f.AudioTrackID(),
				Original: f.IsOriginal(), DRC: f.IsDrc}
			if f.AudioTrack != nil {
				a.TrackName = f.AudioTrack.DisplayName
			}
			resp.Audio = append(resp.Audio, a)
		}
	}
	slices.SortStableFunc(resp.Video, func(a, b videoFormat) int {
		return cmp.Or(cmp.Compare(b.Height, a.Height), cmp.Compare(b.Bitrate, a.Bitrate))
	})
	if a := info.SelectAudio(0, ""); a != nil {
		resp.DefaultAudioItag, resp.DefaultAudioTrackID = &a.Itag, a.AudioTrackID()
	}
	s.Log.Info("video info", "videoId", id, "infoMs", took, "video", len(resp.Video), "audio", len(resp.Audio))
	httpx.JSON(w, http.StatusOK, resp)
}
