package main

import (
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
)

func TestParseLink(t *testing.T) {
	const id = "dQw4w9WgXcQ"
	for _, c := range []struct {
		in    string
		start int64
		ok    bool
	}{
		{id, 0, true},
		{"https://www.youtube.com/watch?v=" + id, 0, true},
		{"youtube.com/watch?v=" + id + "&t=90", 90000, true},
		{"http://m.youtube.com/watch?list=x&v=" + id + "&t=90s", 90000, true},
		{"https://music.youtube.com/watch?v=" + id + "&t=1h2m3s", 3723000, true},
		{"https://youtu.be/" + id + "?si=abc&t=2m", 120000, true},
		{"youtu.be/" + id, 0, true},
		{"https://www.youtube.com/shorts/" + id, 0, true},
		{"https://youtube.com/live/" + id + "?feature=share", 0, true},
		{"https://www.youtube.com/embed/" + id + "?start=12", 12000, true},
		{"https://www.youtube-nocookie.com/embed/" + id, 0, true},
		{"  https://WWW.YOUTUBE.COM/watch?v=" + id + "&t=abc  ", 0, true},
		{"", 0, false},
		{"youtube.com", 0, false},
		{"https://youtube.com.evil.tld/watch?v=" + id, 0, false},
		{"https://evil.tld/watch?v=" + id, 0, false},
		{"https://youtube.com@evil.tld/watch?v=" + id, 0, false},
		{"https://user@youtube.com/watch?v=" + id, 0, false},
		{"javascript:alert(1)", 0, false},
		{"javascript://youtube.com/watch?v=" + id, 0, false},
		{"ftp://youtube.com/watch?v=" + id, 0, false},
		{"https://youtube.com:8080/watch?v=" + id, 0, false},
		{"https://youtube.com/watch?v=short", 0, false},
		{"https://youtube.com/watch?v=" + id + "x", 0, false},
		{"https://youtube.com/channel/" + id, 0, false},
		{"https://youtu.be/" + id + "/more", 0, false},
	} {
		got, start, err := parseLink(c.in)
		if (err == nil) != c.ok {
			t.Errorf("%q: err %v, want ok %v", c.in, err, c.ok)
			continue
		}
		if c.ok && (got != id || start != c.start) {
			t.Errorf("%q: %q at %d, want %q at %d", c.in, got, start, id, c.start)
		}
	}
}

func TestRingHandler(t *testing.T) {
	ring := newLogRing(3)
	var out strings.Builder
	log := slog.New(newRingHandler(ring, slog.NewTextHandler(&out, nil)))
	log.Debug("hidden")
	log.Info("one")
	log.Info("two")
	log.With("a", 1).WithGroup("g").With("b", 2).Info("three", "c", 3, slog.Group("h", "d", 4))
	log.Warn("four", "err", `Post "https://rr1---sn-x.googlevideo.com/videoplayback?sig=SECRET": EOF`, "pot", "pot=SECRET")
	entries, last := ring.after(0)
	if len(entries) != 3 || last != 4 || entries[0].Seq != 2 {
		t.Fatalf("entries %+v last %d", entries, last)
	}
	var attrs []string
	for _, a := range entries[1].Attrs {
		attrs = append(attrs, a.Key+"="+a.Value)
	}
	if got := strings.Join(attrs, " "); got != "a=1 g.b=2 g.c=3 g.h.d=4" {
		t.Errorf("attrs %q", got)
	}
	raw, _ := json.Marshal(entries)
	if strings.Contains(string(raw), "SECRET") || strings.Contains(out.String(), "SECRET") {
		t.Errorf("secret logged: %s %s", raw, out.String())
	}
	if !strings.Contains(out.String(), "g.h.d=4") {
		t.Errorf("stdout: %s", out.String())
	}
	if rest, _ := ring.after(3); len(rest) != 1 || rest[0].Msg != "four" {
		t.Errorf("after 3: %+v", rest)
	}
}

func getVideo(t *testing.T, token http.HandlerFunc, link string) (int, map[string]any) {
	t.Helper()
	t.Setenv("SABR_EARLY_SESSION", "off")
	ts := httptest.NewServer(token)
	t.Cleanup(ts.Close)
	s := newServer(ts.URL, t.TempDir(), io.Discard)
	rec := httptest.NewRecorder()
	s.routes().ServeHTTP(rec, httptest.NewRequest("GET", "/api/video?url="+url.QueryEscape(link), nil))
	var body map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("%v: %s", err, rec.Body)
	}
	return rec.Code, body
}

func TestVideoSuccess(t *testing.T) {
	code, body := getVideo(t, func(w http.ResponseWriter, r *http.Request) {
		io.WriteString(w, `{"serverAbrStreamingUrl":"https://x.googlevideo.com/videoplayback?expire=9999999999",
		"title":"T","durationMs":60000,"metadata":{"author":"A","thumbnailUrl":"https://i.ytimg.com/a.jpg"},
		"adaptiveFormats":[
		{"itag":136,"mimeType":"video/mp4; codecs=\"avc1.4d401f\"","height":720,"width":1280,"qualityLabel":"720p","bitrate":1},
		{"itag":137,"mimeType":"video/mp4; codecs=\"avc1.640028\"","height":1080,"width":1920,"qualityLabel":"1080p","bitrate":2},
		{"itag":140,"mimeType":"audio/mp4; codecs=\"mp4a.40.2\"","bitrate":128000}]}`)
	}, "youtu.be/dQw4w9WgXcQ?t=5")
	if code != 200 || body["videoId"] != "dQw4w9WgXcQ" || body["startMs"] != 5000.0 || body["title"] != "T" ||
		body["author"] != "A" || body["isLive"] != false || body["defaultAudioItag"] != 140.0 || body["defaultAudioTrackId"] != nil {
		t.Fatalf("%d %v", code, body)
	}
	video := body["video"].([]any)
	if len(video) != 2 || video[0].(map[string]any)["itag"] != 137.0 || len(body["audio"].([]any)) != 1 {
		t.Errorf("formats %v", body)
	}
}

func TestVideoRefusal(t *testing.T) {
	code, body := getVideo(t, func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusBadGateway)
		io.WriteString(w, `{"error":"x","playability":{"status":"LOGIN_REQUIRED","reason":"Sign in to confirm your age"}}`)
	}, "dQw4w9WgXcQ")
	if code != 422 || body["code"] != "youtube_refused" || body["detail"] != "LOGIN_REQUIRED : Sign in to confirm your age" {
		t.Fatalf("%d %v", code, body)
	}
}
