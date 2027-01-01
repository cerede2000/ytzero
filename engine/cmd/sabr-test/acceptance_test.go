// Tests for the session acceptance adapted from TypeType-Server, licensed under AGPL-3.0.

package main

import (
	"io"
	"testing"
	"time"
)

func TestAtoiBounded(t *testing.T) {
	for _, c := range []struct {
		in   string
		want int
		ok   bool
	}{
		{"0", 0, true},
		{"12", 12, true},
		{" 30 ", 30, true},
		{"60", 60, true},
		{"61", 60, true},
		{"-1", 0, false},
		{"3a", 0, false},
	} {
		if got, ok := atoiBounded(c.in, 0, 60); got != c.want || ok != c.ok {
			t.Errorf("%q: %d %v, want %d %v", c.in, got, ok, c.want, c.ok)
		}
	}
	if got, _ := atoiBounded("1", 5, 60); got != 5 {
		t.Errorf("below the lower bound: %d", got)
	}
}

func TestAcceptanceStartsOK(t *testing.T) {
	s := newServer("http://127.0.0.1:1", t.TempDir(), io.Discard)
	if got := s.acceptance.State(); got != stateOK {
		t.Errorf("state %q", got)
	}
}

func TestAcceptanceSingleRecovery(t *testing.T) {
	s := newServer("http://127.0.0.1:1", t.TempDir(), io.Discard)
	s.acceptance.running.Store(true)
	if s.acceptance.onHold("test", referenceVideo, 0) {
		t.Error("a second recovery started while one was running")
	}
	s.acceptance.running.Store(false)
	s.acceptance.restUntil.Store(time.Now().Add(time.Minute).UnixMilli())
	if s.acceptance.onHold("test", referenceVideo, 0) {
		t.Error("a recovery started during the rest")
	}
	if s.acceptance.running.Load() {
		t.Error("the rest left the recovery marked running")
	}
}
