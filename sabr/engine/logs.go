package main

import (
	"io"
	"log/slog"
	"regexp"
)

var (
	mediaURLRe = regexp.MustCompile(`(?i)(https?://[^/\s"']*(?:googlevideo|youtube)\.com)/[^\s"']*`)
	secretRe   = regexp.MustCompile(`(?i)\b(pot|po_token|potoken|streamingpot|visitordata|access_token|refresh_token)(["']?\s*[=:]\s*["']?)[^&\s"',}]+`)
)

// redact keeps signed media URLs and tokens out of the logs and of the error details.
func redact(v string) string {
	return secretRe.ReplaceAllString(mediaURLRe.ReplaceAllString(v, "$1/[redacted]"), "$1$2[redacted]")
}

// redactAttr covers the message too: slog hands it over as an attribute.
func redactAttr(_ []string, a slog.Attr) slog.Attr {
	if k := a.Value.Kind(); k == slog.KindString || k == slog.KindAny {
		a.Value = slog.StringValue(redact(a.Value.String()))
	}
	return a
}

func newLogger(out io.Writer) *slog.Logger {
	return slog.New(slog.NewTextHandler(out, &slog.HandlerOptions{Level: slog.LevelInfo, ReplaceAttr: redactAttr}))
}
