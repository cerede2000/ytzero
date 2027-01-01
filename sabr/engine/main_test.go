package main

import (
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"typetype.dev/server/internal/sabr"
)

// fakeToken is a token service and a googlevideo in one: the test sets the session generation, its readiness, the
// player answer and what googlevideo answers to each video.
type fakeToken struct {
	url      string
	notReady atomic.Value // "", "web", "browser" or "tv"
	media    sync.Map     // video id to the stream protection status, or 403

	generation atomic.Value
	player     atomic.Value
	status     atomic.Int64
	calls      atomic.Int64
}

const playable = `{"serverAbrStreamingUrl":"https://x.googlevideo.com/videoplayback?expire=9999999999",
"title":"T","durationMs":60000,"metadata":{"author":"A","thumbnailUrl":"https://i.ytimg.com/a.jpg"},
"adaptiveFormats":[
{"itag":136,"mimeType":"video/mp4; codecs=\"avc1.4d401f\"","height":720,"width":1280,"qualityLabel":"720p","bitrate":1},
{"itag":137,"mimeType":"video/mp4; codecs=\"avc1.640028\"","height":1080,"width":1920,"qualityLabel":"1080p","bitrate":2},
{"itag":140,"mimeType":"audio/mp4; codecs=\"mp4a.40.2\"","bitrate":128000}]}`

const notABot = `{"error":"YouTube MWEB player response is LOGIN_REQUIRED: Sign in to confirm you’re not a bot"}`

func newFake(t *testing.T) (*fakeToken, *Server, *time.Time) {
	t.Helper()
	f := &fakeToken{}
	f.generation.Store("a-1")
	f.player.Store(playable)
	f.status.Store(200)
	ts := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/ready" {
			g := f.generation.Load().(string)
			if g == "" {
				w.WriteHeader(http.StatusInternalServerError)
				return
			}
			not := f.notReady.Load().(string)
			if not != "" {
				w.WriteHeader(http.StatusServiceUnavailable)
			}
			json.NewEncoder(w).Encode(map[string]any{"browserConnected": not != "browser",
				"web": map[string]any{"ready": not != "web", "generation": g}, "tv": map[string]any{"ready": not != "tv"}})
			return
		}
		if r.URL.Path == "/videoplayback" {
			f.serveMedia(w, r.URL.Query().Get("v"))
			return
		}
		f.calls.Add(1)
		w.WriteHeader(int(f.status.Load()))
		player := f.player.Load().(string)
		io.WriteString(w, strings.Replace(player, "https://x.googlevideo.com/videoplayback?",
			f.url+"/videoplayback?v="+r.URL.Query().Get("videoId")+"&", 1))
	}))
	f.url = ts.URL
	f.notReady.Store("")
	t.Cleanup(ts.Close)
	s := newServer(ts.URL, io.Discard)
	now := time.Unix(1_800_000_000, 0)
	s.verdict.now = func() time.Time { return now }
	return f, s, &now
}

// serveMedia answers one SABR request with the init and first segments of both tracks and the protection status.
func (f *fakeToken) serveMedia(w http.ResponseWriter, videoID string) {
	status := byte(1)
	if v, ok := f.media.Load(videoID); ok {
		if v.(int) == http.StatusForbidden {
			w.WriteHeader(http.StatusForbidden)
			return
		}
		status = byte(v.(int))
	}
	// UMP parts and protobuf fields small enough for one byte each.
	part := func(kind byte, payload ...byte) { w.Write(append([]byte{kind, byte(len(payload))}, payload...)) }
	part(58, 0x08, status)
	for id, itag := range []int{137, 140} {
		header := []byte{0x08, byte(id), 0x18, byte(itag&0x7f | 0x80), byte(itag >> 7)}
		part(20, append(header, 0x40, 1)...)
		part(21, byte(id), 'i')
		part(22, byte(id))
		part(20, append(header, 0x48, 1, 0x58, 0, 0x60, 0x88, 0x27)...)
		part(21, byte(id), 's')
		part(22, byte(id))
	}
}

func call(t *testing.T, s *Server, method, path string) (int, map[string]any) {
	t.Helper()
	rec := httptest.NewRecorder()
	s.routes().ServeHTTP(rec, httptest.NewRequest(method, path, nil))
	var body map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("%v: %s", err, rec.Body)
	}
	return rec.Code, body
}

func TestVideoSuccess(t *testing.T) {
	_, s, _ := newFake(t)
	code, body := call(t, s, "GET", "/api/video?id=dQw4w9WgXcQ")
	if code != 200 || body["videoId"] != "dQw4w9WgXcQ" || body["title"] != "T" || body["author"] != "A" ||
		body["isLive"] != false || body["defaultAudioItag"] != 140.0 || body["defaultAudioTrackId"] != nil {
		t.Fatalf("%d %v", code, body)
	}
	if _, ok := body["startMs"]; ok {
		t.Errorf("startMs: %v", body)
	}
	video := body["video"].([]any)
	if len(video) != 2 || video[0].(map[string]any)["itag"] != 137.0 || len(body["audio"].([]any)) != 1 {
		t.Errorf("formats %v", body)
	}
}

func TestVideoIDValidation(t *testing.T) {
	f, s, _ := newFake(t)
	for _, id := range []string{"", "short", "dQw4w9WgXcQx", "dQw4w9WgXc%2F", "..%2F..%2Fetc", "https://youtu.be/dQw4w9WgXcQ"} {
		if code, _ := call(t, s, "GET", "/api/video?id="+id); code != 400 {
			t.Errorf("video %q: %d", id, code)
		}
	}
	if code, _ := call(t, s, "POST", "/api/sabr/playback/nope"); code != 400 {
		t.Errorf("create: %d", code)
	}
	if f.calls.Load() != 0 {
		t.Errorf("token asked %d times", f.calls.Load())
	}
}

func TestOtherRefusal(t *testing.T) {
	f, s, _ := newFake(t)
	f.status.Store(500)
	f.player.Store(`{"error":"x","playability":{"status":"LOGIN_REQUIRED","reason":"Sign in to confirm your age"}}`)
	code, body := call(t, s, "GET", "/api/video?id=dQw4w9WgXcQ")
	if code != 422 || body["code"] != "youtube_refused" || body["detail"] != "LOGIN_REQUIRED : Sign in to confirm your age" {
		t.Fatalf("%d %v", code, body)
	}
	if s.verdict.snapshot() != nil {
		t.Errorf("a refused video is not a refused session")
	}
}

func TestBotRefusalIsTheSessionVerdict(t *testing.T) {
	f, s, _ := newFake(t)
	f.status.Store(500)
	f.player.Store(notABot)
	code, body := call(t, s, "GET", "/api/video?id=dQw4w9WgXcQ")
	if code != 422 || body["code"] != codeSessionRefused {
		t.Fatalf("%d %v", code, body)
	}
	calls := f.calls.Load()
	for method, path := range map[string]string{"GET": "/api/video?id=aaaaaaaaaaa", "POST": "/api/sabr/playback/aaaaaaaaaaa"} {
		if code, body := call(t, s, method, path); code != 422 || body["code"] != codeSessionRefused {
			t.Errorf("%s: %d %v", path, code, body)
		}
	}
	if f.calls.Load() != calls {
		t.Errorf("YouTube was asked again")
	}
	if _, body := call(t, s, "GET", "/api/status"); body["state"] != "refused" || body["verdict"].(map[string]any)["generation"] != "a-1" {
		t.Errorf("status %v", body)
	}
	// A new session from the token service is judged on its own.
	f.generation.Store("a-2")
	f.status.Store(200)
	f.player.Store(playable)
	if code, body := call(t, s, "GET", "/api/video?id=aaaaaaaaaaa"); code != 200 {
		t.Errorf("new generation: %d %v", code, body)
	}
	if _, body := call(t, s, "GET", "/api/status"); body["state"] != "ready" || body["verdict"] != nil {
		t.Errorf("status %v", body)
	}
}

func TestFailedGenerationLookupDoesNotBlock(t *testing.T) {
	f, s, _ := newFake(t)
	s.markRefused(reasonRefused, "dQw4w9WgXcQ", "a-1")
	f.generation.Store("")
	if code, body := call(t, s, "GET", "/api/video?id=dQw4w9WgXcQ"); code != 200 {
		t.Fatalf("%d %v", code, body)
	}
}

func create(t *testing.T, s *Server, videoID string) (int, map[string]any) {
	t.Helper()
	return call(t, s, "POST", "/api/sabr/playback/"+videoID)
}

func TestProtectionCondemnsTheGeneration(t *testing.T) {
	for status, reason := range map[int]string{2: reasonPending, 3: reasonRefused} {
		f, s, _ := newFake(t)
		f.media.Store("dQw4w9WgXcQ", status)
		if code, body := create(t, s, "dQw4w9WgXcQ"); code != 422 || body["code"] != codeSessionRefused {
			t.Fatalf("status %d: %d %v", status, code, body)
		}
		if v := s.verdict.snapshot(); v == nil || v.Generation != "a-1" || v.Reason != reason {
			t.Fatalf("status %d: verdict %+v", status, v)
		}
		calls := f.calls.Load()
		if code, _ := create(t, s, "aaaaaaaaaaa"); code != 422 || f.calls.Load() != calls {
			t.Errorf("status %d: another video was tried: %d", status, code)
		}
	}
}

func TestRefusedMediaEndsOnePlaybackOnly(t *testing.T) {
	f, s, _ := newFake(t)
	f.media.Store("dQw4w9WgXcQ", http.StatusForbidden)
	if code, body := create(t, s, "dQw4w9WgXcQ"); code != 422 || body["code"] != codeSessionRefused {
		t.Fatalf("%d %v", code, body)
	}
	if v := s.verdict.snapshot(); v != nil {
		t.Fatalf("verdict %+v", v)
	}
	if code, body := create(t, s, "aaaaaaaaaaa"); code >= 300 {
		t.Fatalf("another video: %d %v", code, body)
	}
}

func TestReplacedSessionDoesNotCondemnTheNewOne(t *testing.T) {
	f, s, _ := newFake(t)
	code, body := create(t, s, "dQw4w9WgXcQ")
	if code >= 300 {
		t.Fatalf("%d %v", code, body)
	}
	old := s.Sabr.Lookup(body["sessionId"].(string))
	if g := s.generationOf(old); g != "a-1" {
		t.Fatalf("generation %q", g)
	}
	f.generation.Store("a-2")
	s.markRefused(reasonPending, old.VideoID, s.generationOf(old))
	if v := s.verdict.snapshot(); v != nil {
		t.Fatalf("verdict %+v", v)
	}
	// Nor does it replace the new session's own verdict.
	s.markRefused(reasonRefused, "aaaaaaaaaaa", "a-2")
	s.markRefused(reasonPending, old.VideoID, "a-1")
	if v := s.verdict.snapshot(); v == nil || v.Generation != "a-2" || v.Reason != reasonRefused {
		t.Fatalf("verdict %+v", v)
	}
}

func TestSessionGenerationsAreDropped(t *testing.T) {
	_, s, _ := newFake(t)
	_, first := create(t, s, "dQw4w9WgXcQ")
	_, second := create(t, s, "aaaaaaaaaaa")
	if len(s.generations) != 2 {
		t.Fatalf("%v", s.generations)
	}
	id := first["sessionId"].(string)
	rec := httptest.NewRecorder()
	s.routes().ServeHTTP(rec, httptest.NewRequest("DELETE", "/api/sabr/playback/"+id, nil))
	if _, ok := s.generations[id]; ok || rec.Code != 204 {
		t.Errorf("released session kept: %d", rec.Code)
	}
	// A session the store swept on its own goes with the next one.
	s.Sabr.Release(s.Sabr.Lookup(second["sessionId"].(string)))
	create(t, s, "bbbbbbbbbbb")
	if len(s.generations) != 1 {
		t.Errorf("%v", s.generations)
	}
}

func TestReadinessIgnoresTheTVToken(t *testing.T) {
	f, s, _ := newFake(t)
	for not, want := range map[string]string{"": "ready", "tv": "ready", "web": "starting", "browser": "starting"} {
		f.notReady.Store(not)
		if _, body := call(t, s, "GET", "/api/status"); body["state"] != want {
			t.Errorf("%q not ready: %v", not, body["state"])
		}
	}
}

func TestVerdict(t *testing.T) {
	now := time.Unix(1_800_000_000, 0)
	v := verdict{now: func() time.Time { return now }}
	if v.mark("", reasonRefused) || v.blocks("", true) {
		t.Fatal("an unknown generation is never refused")
	}
	if !v.mark("g1", reasonPending) || !v.blocks("g1", true) || v.blocks("g2", true) {
		t.Fatal("same generation only")
	}
	now = now.Add(refusalHold - time.Second)
	if v.mark("g1", reasonRefused) {
		t.Fatal("a later refusal extends the hold")
	}
	if !v.blocks("g1", true) {
		t.Fatal("held")
	}
	now = now.Add(time.Second)
	if v.blocks("g1", false) || v.blocks("g1", true) {
		t.Fatal("one playback tries again")
	}
	if !v.blocks("g1", true) {
		t.Fatal("only one")
	}
	if !v.mark("g1", reasonRefused) || !v.blocks("g1", false) {
		t.Fatal("refused again")
	}
	now = now.Add(refusalHold)
	if v.blocks("g1", true) {
		t.Fatal("one playback tries again")
	}
	now = now.Add(trialGrace)
	if v.blocks("g1", true) || v.blocks("g1", true) {
		t.Fatal("a trial that was not refused opens to all")
	}
	if v.observe("") || v.snapshot() == nil {
		t.Fatal("unknown generation clears")
	}
	if !v.observe("g2") || v.snapshot() != nil || v.blocks("g2", true) {
		t.Fatal("a new generation clears")
	}
	if v.mark("g1", reasonRefused) || v.snapshot() != nil {
		t.Fatal("a replaced session is not marked")
	}
}

func TestFailureMapping(t *testing.T) {
	for kind, want := range map[string]struct {
		status int
		code   string
	}{
		sabr.FailUpstreamRefused: {422, codeSessionRefused},
		sabr.FailSessionChanged:  {503, "sabr_session_expired"},
		sabr.FailUpstreamTimeout: {503, "sabr_upstream_timeout"},
		sabr.FailContentMissing:  {422, "sabr_content_unavailable"},
	} {
		rec := httptest.NewRecorder()
		sabrFailure(rec, httptest.NewRequest("GET", "/", nil), kind)
		if rec.Code != want.status || !strings.Contains(rec.Body.String(), `"`+want.code+`"`) {
			t.Errorf("%s: %d %s", kind, rec.Code, rec.Body)
		}
		if want.status == 422 && rec.Header().Get("Retry-After") != "" {
			t.Errorf("%s: retry", kind)
		}
	}
}

func TestLogRedaction(t *testing.T) {
	var out strings.Builder
	log := newLogger(&out)
	log.With("url", "https://www.youtube.com/watch?v=SECRET").WithGroup("g").Warn(
		`Post "https://rr1---sn-x.googlevideo.com/videoplayback?sig=SECRET": EOF`,
		"err", io.ErrUnexpectedEOF, "pot", "pot=SECRET", "n", 3)
	if strings.Contains(out.String(), "SECRET") || !strings.Contains(out.String(), "g.n=3") {
		t.Errorf("%s", out.String())
	}
}
