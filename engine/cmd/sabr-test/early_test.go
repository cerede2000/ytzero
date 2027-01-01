package main

import (
	"io"
	"testing"

	"typetype.dev/server/internal/sabr"
)

// No BaseURL: a session created by these tests never reaches the network.
func earlyInfo() *sabr.Info {
	return &sabr.Info{DurationMs: 60000, Formats: []sabr.Format{
		{Itag: 136, MimeType: `video/mp4; codecs="avc1.4d401f"`, Height: 720},
		{Itag: 140, MimeType: `audio/mp4; codecs="mp4a.40.2"`, Bitrate: 128000},
	}}
}

var earlyKey = prewarmKey("dQw4w9WgXcQ", 136, 140, "", 0, false)

func TestEarlySessionDisabledByEnv(t *testing.T) {
	s := newServer("http://127.0.0.1:1", t.TempDir(), io.Discard)
	t.Setenv("SABR_EARLY_SESSION", "off")
	s.earlySession("dQw4w9WgXcQ", earlyInfo())
	if s.Sabr.HasPrewarmed(earlyKey) {
		t.Fatal("session prepared while disabled")
	}
	t.Setenv("SABR_EARLY_SESSION", "")
	s.earlySession("dQw4w9WgXcQ", earlyInfo())
	ss, _ := s.Sabr.TakePrewarmed(earlyKey)
	if ss == nil {
		t.Fatal("no session prepared once enabled")
	}
	s.Sabr.Release(ss)
}

func TestEarlySessionSkipsLive(t *testing.T) {
	s := newServer("http://127.0.0.1:1", t.TempDir(), io.Discard)
	t.Setenv("SABR_EARLY_SESSION", "")
	hls, running := earlyInfo(), earlyInfo()
	hls.Live, running.Broadcast = true, true
	for _, info := range []*sabr.Info{hls, running} {
		s.earlySession("dQw4w9WgXcQ", info)
		if s.Sabr.HasPrewarmed(earlyKey) {
			t.Error("session prepared for a live")
		}
	}
}
