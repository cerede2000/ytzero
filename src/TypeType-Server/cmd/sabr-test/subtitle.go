package main

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"

	"typetype.dev/server/internal/sabr"
	"typetype.dev/server/internal/youtube"
)

const maxSubtitleBytes = 5 << 20

// A redirect is not followed: only the checked timedtext address is ever fetched.
var captionClient = &http.Client{CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}

// captionURL is the WebVTT address of the track lang names, by its vssId or else its language (a written track before
// an automatic one), or "" when there is none on YouTube.
func captionURL(captions []sabr.Caption, lang string) string {
	var found *sabr.Caption
	for i := range captions {
		c := &captions[i]
		if c.VssID == lang {
			found = c
			break
		}
		if c.Language == lang && (found == nil || autoCaption(found.VssID) && !autoCaption(c.VssID)) {
			found = c
		}
	}
	if found == nil {
		return ""
	}
	sub, ok := youtube.NewSubtitle(found.URL, found.Language, found.VssID)
	if !ok {
		return ""
	}
	u, err := url.Parse(sub.URL)
	if err != nil || u.Scheme != "https" || u.Path != "/api/timedtext" ||
		(u.Hostname() != "youtube.com" && !strings.HasSuffix(u.Hostname(), ".youtube.com")) {
		return ""
	}
	q := u.Query()
	q.Set("fmt", "vtt")
	u.RawQuery = q.Encode()
	return u.String()
}

func fetchVTT(ctx context.Context, target string) ([]byte, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, target, nil)
	if err != nil {
		return nil, err
	}
	res, err := captionClient.Do(req)
	if err != nil {
		// The *url.Error around it carries the signed address.
		var ue *url.Error
		if errors.As(err, &ue) {
			err = ue.Err
		}
		return nil, err
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("timedtext status %d", res.StatusCode)
	}
	b, err := io.ReadAll(io.LimitReader(res.Body, maxSubtitleBytes+1))
	if err != nil {
		return nil, err
	}
	if len(b) > maxSubtitleBytes || !bytes.HasPrefix(bytes.TrimPrefix(b, []byte("\uFEFF")), []byte("WEBVTT")) {
		return nil, fmt.Errorf("timedtext gave no WebVTT (%d bytes)", len(b))
	}
	return b, nil
}

func (s *Server) subtitles(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	id, lang := r.URL.Query().Get("v"), r.URL.Query().Get("lang")
	if !videoIDRe.MatchString(id) || lang == "" {
		writeAPIError(w, http.StatusBadRequest, "bad_subtitle_request", "Demande de sous-titres non reconnue.", "")
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), videoInfoTimeout)
	defer cancel()
	info, err := s.Sabr.Token().Info(ctx, id)
	if err != nil {
		s.Log.Warn("subtitles info", "videoId", id, "err", err)
		writeInfoError(w, r, err)
		return
	}
	target := captionURL(info.Captions, lang)
	if target == "" {
		writeAPIError(w, http.StatusNotFound, "subtitle_not_found", "Cette vidéo n'a pas de sous-titres dans cette langue.", "")
		return
	}
	vtt, err := fetchVTT(ctx, target)
	if err != nil {
		s.Log.Warn("subtitles fetch", "videoId", id, "lang", lang, "err", err)
		writeAPIError(w, http.StatusBadGateway, "subtitle_failed", "YouTube n'a pas fourni les sous-titres.", err.Error())
		return
	}
	w.Header().Set("Content-Type", "text/vtt; charset=utf-8")
	w.Write(vtt)
}
