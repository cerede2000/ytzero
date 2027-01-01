// Adapted from TypeType-Server (internal/api/sabr_early.go), licensed under AGPL-3.0.

package main

import (
	"os"
	"strings"

	"typetype.dev/server/internal/sabr"
)

// earlySession prepares a session as soon as the video info is known, under the key a later create looks up. A guess
// the player does not confirm is released by the store's idle sweep.
func (s *Server) earlySession(videoID string, info *sabr.Info) {
	if info == nil || info.Live || info.RunningLive() || strings.EqualFold(os.Getenv("SABR_EARLY_SESSION"), "off") {
		return
	}
	audio, video := info.SelectAudio(0, ""), defaultVideo(info)
	if audio == nil || video == nil {
		return
	}
	var track string
	if id := audio.AudioTrackID(); id != nil {
		track = *id
	}
	key := prewarmKey(videoID, video.Itag, audio.Itag, track, 0, false)
	if s.Sabr.HasPrewarmed(key) {
		return
	}
	s.Sabr.Remember(key, s.Sabr.Create(info, videoID, videoID, video, audio, 0, false, 0), 0)
	s.Log.Info("sabr_early", "videoId", videoID, "videoItag", video.Itag, "audioItag", audio.Itag)
}
