// YouTube search for the test page: InnerTube results and the suggestions of the search box.

package main

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"time"

	"typetype.dev/server/internal/httpx"
)

const (
	searchURL       = "https://www.youtube.com/youtubei/v1/search"
	suggestURL      = "https://suggestqueries.google.com/complete/search?client=youtube&ds=yt&hl=fr&ie=utf-8&oe=utf-8&q="
	searchUserAgent = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36"
	searchTTL       = 10 * time.Minute
	suggestTTL      = 30 * time.Minute
)

type searchItem struct {
	VideoID      string `json:"videoId"`
	Title        string `json:"title"`
	Author       string `json:"author"`
	DurationText string `json:"durationText"`
	ViewCount    string `json:"viewCount"`
	Published    string `json:"published"`
	ThumbnailURL string `json:"thumbnailUrl"`
	IsLive       bool   `json:"isLive"`
	IsShort      bool   `json:"isShort"`
}

type searchResponse struct {
	Items            []searchItem `json:"items"`
	NextPage         string       `json:"nextPage,omitempty"`
	SearchSuggestion string       `json:"searchSuggestion,omitempty"`
	IsCorrected      bool         `json:"isCorrected"`
	Query            string       `json:"query"`
}

type searchEntry struct {
	value any
	until time.Time
}

var searchCache, suggestCache sync.Map // key -> searchEntry

func cachedSearch(cache *sync.Map, key string) (any, bool) {
	v, ok := cache.Load(key)
	if !ok || time.Now().After(v.(searchEntry).until) {
		return nil, false
	}
	return v.(searchEntry).value, true
}

// rememberSearch stores a value and drops the expired ones, so the map does not grow for ever.
func rememberSearch(cache *sync.Map, key string, value any, ttl time.Duration) {
	now := time.Now()
	cache.Range(func(k, v any) bool {
		if now.After(v.(searchEntry).until) {
			cache.Delete(k)
		}
		return true
	})
	cache.Store(key, searchEntry{value: value, until: now.Add(ttl)})
}

// dig walks decoded JSON by object keys (string) and array indexes (int); nil when the path is absent.
func dig(v any, path ...any) any {
	for _, step := range path {
		switch k := step.(type) {
		case string:
			m, _ := v.(map[string]any)
			v = m[k]
		case int:
			a, _ := v.([]any)
			if k < 0 || k >= len(a) {
				return nil
			}
			v = a[k]
		}
	}
	return v
}

// strVal reads an InnerTube text: a plain string, simpleText, or the joined runs.
func strVal(v any) string {
	if s, ok := v.(string); ok {
		return s
	}
	if s, ok := dig(v, "simpleText").(string); ok {
		return s
	}
	var b strings.Builder
	runs, _ := dig(v, "runs").([]any)
	for _, r := range runs {
		s, _ := dig(r, "text").(string)
		b.WriteString(s)
	}
	return b.String()
}

func parseVideo(r any) searchItem {
	item := searchItem{
		VideoID:      strVal(dig(r, "videoId")),
		Title:        strVal(dig(r, "title")),
		Author:       strVal(dig(r, "ownerText")),
		DurationText: strVal(dig(r, "lengthText")),
		ViewCount:    strVal(dig(r, "viewCountText")),
		Published:    strVal(dig(r, "publishedTimeText")),
	}
	thumbs, _ := dig(r, "thumbnail", "thumbnails").([]any)
	item.ThumbnailURL = strVal(dig(thumbs, len(thumbs)-1, "url"))
	badges, _ := dig(r, "badges").([]any)
	for _, b := range badges {
		if strVal(dig(b, "metadataBadgeRenderer", "style")) == "BADGE_STYLE_TYPE_LIVE_NOW" {
			item.IsLive = true
		}
	}
	overlays, _ := dig(r, "thumbnailOverlays").([]any)
	for _, o := range overlays {
		switch strVal(dig(o, "thumbnailOverlayTimeStatusRenderer", "style")) {
		case "LIVE":
			item.IsLive = true
		case "SHORTS":
			item.IsShort = true
		}
	}
	if dig(r, "navigationEndpoint", "reelWatchEndpoint") != nil {
		item.IsShort = true
	}
	return item
}

// parseSearch reads a first page (contents) as well as a continuation (onResponseReceivedCommands).
func parseSearch(root any) searchResponse {
	out := searchResponse{Items: []searchItem{}}
	sections, _ := dig(root, "contents", "twoColumnSearchResultsRenderer", "primaryContents", "sectionListRenderer", "contents").([]any)
	commands, _ := dig(root, "onResponseReceivedCommands").([]any)
	for _, c := range commands {
		more, _ := dig(c, "appendContinuationItemsAction", "continuationItems").([]any)
		sections = append(sections, more...)
	}
	for _, section := range sections {
		if token := strVal(dig(section, "continuationItemRenderer", "continuationEndpoint", "continuationCommand", "token")); token != "" {
			out.NextPage = base64.RawURLEncoding.EncodeToString([]byte(token))
		}
		contents, _ := dig(section, "itemSectionRenderer", "contents").([]any)
		for _, c := range contents {
			if v := dig(c, "videoRenderer"); v != nil {
				if item := parseVideo(v); item.VideoID != "" {
					out.Items = append(out.Items, item)
				}
			}
			if s := strVal(dig(c, "showingResultsForRenderer", "correctedQuery")); s != "" {
				out.SearchSuggestion, out.IsCorrected = s, true
			}
			if s := strVal(dig(c, "didYouMeanRenderer", "correctedQuery")); s != "" {
				out.SearchSuggestion = s
			}
		}
	}
	return out
}

// fetchYouTube sends the request and gives the body of a 200 answer.
func fetchYouTube(req *http.Request) ([]byte, error) {
	req.Header.Set("User-Agent", searchUserAgent)
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("status %d", res.StatusCode)
	}
	return io.ReadAll(io.LimitReader(res.Body, 8<<20))
}

func searchYouTube(ctx context.Context, query, token string) (searchResponse, error) {
	body := map[string]any{"context": map[string]any{"client": map[string]any{
		"clientName": "WEB", "clientVersion": "2.20261216.00.00", "hl": "fr", "gl": "FR"}}}
	if token != "" {
		body["continuation"] = token
	} else {
		body["query"] = query
	}
	raw, err := json.Marshal(body)
	if err != nil {
		return searchResponse{}, err
	}
	ctx, cancel := context.WithTimeout(ctx, 15*time.Second)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, searchURL, bytes.NewReader(raw))
	if err != nil {
		return searchResponse{}, err
	}
	req.Header.Set("Content-Type", "application/json")
	if bearer := accessToken(); bearer != "" {
		req.Header.Set("Authorization", "Bearer "+bearer)
	}
	answer, err := fetchYouTube(req)
	if err != nil {
		return searchResponse{}, err
	}
	var root any
	if err := json.Unmarshal(answer, &root); err != nil {
		return searchResponse{}, err
	}
	return parseSearch(root), nil
}

// parseSuggestions reads the JSONP answer, whatever the name of its wrapper: name(["query",[["s",0],…],…]).
func parseSuggestions(raw []byte) ([]string, error) {
	start, end := bytes.IndexByte(raw, '('), bytes.LastIndexByte(raw, ')')
	if start < 0 || end <= start {
		return nil, errors.New("not a JSONP answer")
	}
	var root any
	if err := json.Unmarshal(raw[start+1:end], &root); err != nil {
		return nil, err
	}
	out := []string{}
	list, _ := dig(root, 1).([]any)
	for _, e := range list {
		if s, ok := dig(e, 0).(string); ok {
			out = append(out, s)
		}
	}
	return out, nil
}

func fetchSuggestions(ctx context.Context, query string) ([]string, error) {
	ctx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, suggestURL+url.QueryEscape(query), nil)
	if err != nil {
		return nil, err
	}
	answer, err := fetchYouTube(req)
	if err != nil {
		return nil, err
	}
	return parseSuggestions(answer)
}

func (s *Server) searchHandler(w http.ResponseWriter, r *http.Request) {
	query := strings.TrimSpace(r.URL.Query().Get("q"))
	page := r.URL.Query().Get("page")
	if query == "" && page == "" {
		httpx.Error(w, r, http.StatusBadRequest, "Missing q", "bad_request")
		return
	}
	token, err := base64.RawURLEncoding.DecodeString(page)
	if err != nil {
		httpx.Error(w, r, http.StatusBadRequest, "Invalid page", "bad_request")
		return
	}
	key := query + "\x00" + page
	if v, ok := cachedSearch(&searchCache, key); ok {
		httpx.JSON(w, http.StatusOK, v)
		return
	}
	out, err := searchYouTube(r.Context(), query, string(token))
	if err != nil {
		s.Log.Warn("search failed", "err", err)
		httpx.Error(w, r, http.StatusBadGateway, "La recherche YouTube a échoué.", "search_failed")
		return
	}
	out.Query = query
	rememberSearch(&searchCache, key, out, searchTTL)
	httpx.JSON(w, http.StatusOK, out)
}

func (s *Server) suggestionsHandler(w http.ResponseWriter, r *http.Request) {
	query := strings.TrimSpace(r.URL.Query().Get("q"))
	if query == "" {
		httpx.JSON(w, http.StatusOK, []string{})
		return
	}
	if v, ok := cachedSearch(&suggestCache, query); ok {
		httpx.JSON(w, http.StatusOK, v)
		return
	}
	out, err := fetchSuggestions(r.Context(), query)
	if err != nil {
		s.Log.Warn("suggestions failed", "err", err)
		httpx.Error(w, r, http.StatusBadGateway, "Suggestions indisponibles.", "suggestions_failed")
		return
	}
	rememberSearch(&suggestCache, query, out, suggestTTL)
	httpx.JSON(w, http.StatusOK, out)
}
