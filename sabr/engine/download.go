package main

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"strconv"
	"strings"
	"sync"
	"time"

	"typetype.dev/server/internal/sabr"
)

const downloadTimeout = 10 * time.Minute

func (s *Server) acquireDownload(w http.ResponseWriter) bool {
	select {
	case s.dlSem <- struct{}{}:
		return true
	default:
		plain(w, nil, http.StatusTooManyRequests, "Too many concurrent downloads")
		return false
	}
}

func (s *Server) releaseDownload() { <-s.dlSem }

func (s *Server) downloadFormats(w http.ResponseWriter, r *http.Request) {
	videoID := r.URL.Query().Get("v")
	if !videoIDRe.MatchString(videoID) {
		plain(w, r, http.StatusBadRequest, "Invalid video id")
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), sabrInfoTimeout)
	info, err := s.Sabr.Token().Info(ctx, videoID)
	cancel()
	if err != nil {
		s.writeInfoError(w, r, videoID, "", err)
		return
	}
	type qualityOption struct {
		Quality    string `json:"quality"`
		VideoItag  int    `json:"videoItag"`
		AudioItag  int    `json:"audioItag"`
		VideoCodec string `json:"videoCodec"`
		Width      int    `json:"width"`
		Height     int    `json:"height"`
		Size       int64  `json:"size,omitempty"`
	}
	audio := info.SelectAudio(0, "")
	if audio == nil {
		plain(w, r, http.StatusUnprocessableEntity, "No audio track available")
		return
	}
	audioSize := audio.Size.Int()

	var options []qualityOption
	seen := map[string]bool{}
	for _, f := range info.Formats {
		if !f.IsVideo() {
			continue
		}
		label := f.QualityLabel
		if label == "" || seen[label] {
			continue
		}
		seen[label] = true
		codec := "?"
		if strings.Contains(f.MimeType, "vp9") || strings.Contains(f.MimeType, "vp09") {
			codec = "VP9"
		} else if strings.Contains(f.MimeType, "av01") {
			codec = "AV1"
		} else if strings.Contains(f.MimeType, "avc1") {
			codec = "H.264"
		}
		options = append(options, qualityOption{
			Quality: label, VideoItag: f.Itag, AudioItag: audio.Itag,
			VideoCodec: codec, Width: f.Width, Height: f.Height,
			Size: f.Size.Int() + audioSize,
		})
	}
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(options)
}

func (s *Server) downloadVideo(w http.ResponseWriter, r *http.Request) {
	videoID := r.URL.Query().Get("v")
	if !videoIDRe.MatchString(videoID) {
		plain(w, r, http.StatusBadRequest, "Invalid video id")
		return
	}
	videoItag, _ := strconv.Atoi(r.URL.Query().Get("videoItag"))
	audioItag, _ := strconv.Atoi(r.URL.Query().Get("audioItag"))
	if videoItag <= 0 || audioItag <= 0 {
		plain(w, r, http.StatusBadRequest, "videoItag and audioItag required")
		return
	}
	if !s.acquireDownload(w) {
		return
	}
	defer s.releaseDownload()

	ctx, cancel := context.WithTimeout(r.Context(), downloadTimeout)
	defer cancel()

	info, err := s.Sabr.Token().Info(ctx, videoID)
	if err != nil {
		s.writeInfoError(w, r, videoID, "", err)
		return
	}

	var vFmt, aFmt *sabr.Format
	for i := range info.Formats {
		if info.Formats[i].Itag == videoItag {
			vFmt = &info.Formats[i]
		}
		if info.Formats[i].Itag == audioItag {
			aFmt = &info.Formats[i]
		}
	}
	if vFmt == nil || aFmt == nil {
		plain(w, r, http.StatusNotFound, "Format not found")
		return
	}

	ss := s.Sabr.Create(info, videoID, "download", vFmt, aFmt, 0, false, 0)
	defer s.Sabr.Release(ss)

	vr, vw, err := os.Pipe()
	if err != nil {
		plain(w, r, http.StatusInternalServerError, "Internal error")
		return
	}
	ar, aw, err := os.Pipe()
	if err != nil {
		vr.Close()
		vw.Close()
		plain(w, r, http.StatusInternalServerError, "Internal error")
		return
	}

	label := vFmt.QualityLabel
	if label == "" {
		label = fmt.Sprintf("%dp", vFmt.Height)
	}
	filename := fmt.Sprintf("%s_%s.mkv", videoID, label)

	cmd := exec.CommandContext(ctx, "ffmpeg",
		"-i", "/dev/fd/3", "-i", "/dev/fd/4",
		"-c", "copy", "-f", "matroska", "-y", "pipe:1")
	cmd.ExtraFiles = []*os.File{vr, ar}
	cmd.Stdout = w
	cmd.Stderr = io.Discard

	w.Header().Set("Content-Type", "video/x-matroska")
	w.Header().Set("Content-Disposition", fmt.Sprintf(`attachment; filename="%s"`, filename))
	w.Header().Set("Cache-Control", "no-store")

	if err := cmd.Start(); err != nil {
		vr.Close()
		vw.Close()
		ar.Close()
		aw.Close()
		s.Log.Warn("download_ffmpeg_start", "err", err)
		return
	}
	vr.Close()
	ar.Close()

	var wg sync.WaitGroup
	wg.Add(2)
	go func() {
		defer wg.Done()
		defer vw.Close()
		if err := pipeTrack(ctx, ss, videoItag, vw); err != nil && ctx.Err() == nil {
			s.Log.Warn("download_video_track", "err", err)
		}
	}()
	go func() {
		defer wg.Done()
		defer aw.Close()
		if err := pipeTrack(ctx, ss, audioItag, aw); err != nil && ctx.Err() == nil {
			s.Log.Warn("download_audio_track", "err", err)
		}
	}()
	wg.Wait()
	if err := cmd.Wait(); err != nil && ctx.Err() == nil {
		s.Log.Warn("download_ffmpeg", "err", err)
	}
}

func pipeTrack(ctx context.Context, ss *sabr.Session, itag int, w io.Writer) error {
	initData, ok := ss.Init(ctx, itag, 30*time.Second)
	if !ok {
		return fmt.Errorf("init segment timeout for itag %d", itag)
	}
	if _, err := w.Write(initData); err != nil {
		return err
	}
	for seq := 1; ctx.Err() == nil; seq++ {
		seg, ok := ss.Media(ctx, itag, seq, 30*time.Second)
		if !ok {
			break
		}
		_, err := w.Write(seg.Data())
		seg.Release()
		if err != nil {
			return err
		}
	}
	return ctx.Err()
}
