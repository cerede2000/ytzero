package main

import (
	"cmp"
	"context"
	"errors"
	"net/http"
	"net/url"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"time"

	"typetype.dev/server/internal/httpx"
	"typetype.dev/server/internal/sabr"
)

const (
	videoInfoTimeout = 20 * time.Second
	badLinkText      = "Lien non reconnu : collez un lien YouTube ou un identifiant de vidéo de 11 caractères."
)

var (
	videoIDRe = regexp.MustCompile(`^[A-Za-z0-9_-]{11}$`)
	secondsRe = regexp.MustCompile(`^(\d{1,7})s?$`)
	clockRe   = regexp.MustCompile(`^(?:(\d{1,4})h)?(?:(\d{1,6})m)?(?:(\d{1,7})s)?$`)

	errBadLink = errors.New("not a YouTube video link")
)

// parseLink reads a bare video id or a YouTube link into the id and the start time its t= or start= asks for.
func parseLink(raw string) (id string, startMs int64, err error) {
	raw = strings.TrimSpace(raw)
	if videoIDRe.MatchString(raw) {
		return raw, 0, nil
	}
	if !strings.Contains(raw, "://") {
		raw = "https://" + raw
	}
	u, err := url.Parse(raw)
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.User != nil || u.Port() != "" {
		return "", 0, errBadLink
	}
	q := u.Query()
	parts := strings.Split(strings.Trim(u.Path, "/"), "/")
	switch strings.ToLower(u.Hostname()) {
	case "youtu.be":
		if len(parts) == 1 {
			id = parts[0]
		}
	case "youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtube-nocookie.com", "www.youtube-nocookie.com":
		switch {
		case len(parts) == 1 && parts[0] == "watch":
			id = q.Get("v")
		case len(parts) == 2 && (parts[0] == "shorts" || parts[0] == "live" || parts[0] == "embed"):
			id = parts[1]
		}
	}
	if !videoIDRe.MatchString(id) {
		return "", 0, errBadLink
	}
	t := q.Get("t")
	if t == "" {
		t = q.Get("start")
	}
	return id, parseTime(t), nil
}

// parseTime reads 90, 90s or 1h2m3s into milliseconds, 0 for anything else.
func parseTime(v string) int64 {
	if m := secondsRe.FindStringSubmatch(v); m != nil {
		n, _ := strconv.ParseInt(m[1], 10, 64)
		return n * 1000
	}
	m := clockRe.FindStringSubmatch(v)
	if m == nil {
		return 0
	}
	var total int64
	for i, unit := range []int64{3600, 60, 1} {
		n, _ := strconv.ParseInt(m[i+1], 10, 64)
		total += n * unit
	}
	return total * 1000
}

type apiError struct {
	Error  string `json:"error"`
	Code   string `json:"code"`
	Detail string `json:"detail"`
}

func writeAPIError(w http.ResponseWriter, status int, code, msg, detail string) {
	httpx.JSON(w, status, apiError{Error: msg, Code: code, Detail: redact(detail)})
}

// writeInfoError says why the token service gave no session.
func writeInfoError(w http.ResponseWriter, r *http.Request, err error) {
	var te *sabr.TokenError
	if errors.As(err, &te) && te.Refusal != nil {
		p := te.Refusal
		detail := p.Status
		for _, v := range []string{p.Reason, p.Subreason} {
			if v != "" {
				detail += " : " + v
			}
		}
		writeAPIError(w, http.StatusUnprocessableEntity, "youtube_refused", "YouTube refuse de lire cette vidéo.", detail)
		return
	}
	if errors.Is(r.Context().Err(), context.Canceled) {
		w.WriteHeader(httpx.ClientClosedRequest)
		return
	}
	if errors.Is(err, context.DeadlineExceeded) {
		writeAPIError(w, http.StatusGatewayTimeout, "token_timeout",
			"Le service de jeton n'a pas répondu à temps. Réessayez dans un instant.", err.Error())
		return
	}
	writeAPIError(w, http.StatusBadGateway, "token_failed", "Impossible d'ouvrir une session YouTube.", err.Error())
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

type captionTrack struct {
	Language string `json:"language"`
	VssID    string `json:"vssId"`
	Label    string `json:"label"`
	Auto     bool   `json:"auto"`
}

type chapter struct {
	Title   string `json:"title"`
	StartMs int64  `json:"startMs"`
}

func autoCaption(vssID string) bool { return strings.HasPrefix(vssID, "a.") }

func captionTracks(captions []sabr.Caption) []captionTrack {
	out := []captionTrack{}
	for _, c := range captions {
		if c.URL == "" || c.Language == "" || c.VssID == "" {
			continue
		}
		t := captionTrack{Language: c.Language, VssID: c.VssID, Label: c.Language, Auto: autoCaption(c.VssID)}
		if t.Auto {
			t.Label = "Auto"
		}
		out = append(out, t)
	}
	return out
}

// Chapter rules and patterns adapted from TypeType-Server (internal/youtube/chapters.go), licensed under AGPL-3.0.
const (
	minChapters       = 3
	minChapterMs      = 10_000
	chapterSeparators = " \t-–—:|.•·►▶()[]"
)

var (
	chapterStartRe = regexp.MustCompile(`^[^\p{L}\p{N}]*((?:\d{1,2}:)?\d{1,2}:\d{2})(?:[^\d:]|$)(.*)$`)
	chapterEndRe   = regexp.MustCompile(`^(.*[^\d:])((?:\d{1,2}:)?\d{1,2}:\d{2})[^\p{L}\p{N}]*$`)
)

// descriptionChapters reads the chapters a description lists, by the rules YouTube publishes: the first at 0:00, at
// least three, in order, ten seconds each.
func descriptionChapters(description string, durationMs int64) []chapter {
	none, out := []chapter{}, []chapter{}
	for line := range strings.Lines(description) {
		line = strings.TrimSpace(line)
		stamp, title := "", ""
		if m := chapterStartRe.FindStringSubmatch(line); m != nil {
			stamp, title = m[1], m[2]
		} else if m := chapterEndRe.FindStringSubmatch(line); m != nil {
			stamp, title = m[2], m[1]
		}
		title = strings.Trim(title, chapterSeparators)
		if stamp == "" || title == "" {
			continue
		}
		start := stampMs(stamp)
		if len(out) == 0 && start != 0 {
			continue
		}
		if len(out) > 0 && start < out[len(out)-1].StartMs+minChapterMs {
			return none
		}
		out = append(out, chapter{Title: title, StartMs: start})
	}
	if len(out) < minChapters || out[len(out)-1].StartMs+minChapterMs > durationMs {
		return none
	}
	return out
}

func stampMs(stamp string) int64 {
	var seconds int64
	for part := range strings.SplitSeq(stamp, ":") {
		n, _ := strconv.ParseInt(part, 10, 64)
		seconds = seconds*60 + n
	}
	return seconds * 1000
}

type videoResponse struct {
	VideoID             string         `json:"videoId"`
	StartMs             int64          `json:"startMs"`
	Title               string         `json:"title"`
	Author              string         `json:"author"`
	DurationMs          int64          `json:"durationMs"`
	ThumbnailURL        string         `json:"thumbnailUrl"`
	IsLive              bool           `json:"isLive"`
	InfoMs              int64          `json:"infoMs"`
	Video               []videoFormat  `json:"video"`
	Audio               []audioFormat  `json:"audio"`
	DefaultAudioItag    *int           `json:"defaultAudioItag"`
	DefaultAudioTrackID *string        `json:"defaultAudioTrackId"`
	Captions            []captionTrack `json:"captions"`
	Chapters            []chapter      `json:"chapters"`
}

func (s *Server) video(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	id, startMs, err := parseLink(r.URL.Query().Get("url"))
	if err != nil {
		writeAPIError(w, http.StatusBadRequest, "bad_link", badLinkText, "")
		return
	}
	began := time.Now()
	ctx, cancel := context.WithTimeout(r.Context(), videoInfoTimeout)
	info, err := s.Sabr.Token().Info(ctx, id)
	cancel()
	took := time.Since(began).Milliseconds()
	if err != nil {
		s.Log.Warn("video info", "videoId", id, "infoMs", took, "err", err)
		writeInfoError(w, r, err)
		return
	}
	go s.earlySession(id, info)
	resp := videoResponse{VideoID: id, StartMs: startMs, Title: cmp.Or(info.Meta.Title, info.Title), Author: info.Meta.Author,
		DurationMs: info.DurationMs, ThumbnailURL: info.Meta.ThumbnailURL, IsLive: info.RunningLive(), InfoMs: took,
		Video: []videoFormat{}, Audio: []audioFormat{},
		Captions: captionTracks(info.Captions), Chapters: descriptionChapters(info.Meta.Description, info.DurationMs)}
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
