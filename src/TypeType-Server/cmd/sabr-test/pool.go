package main

import (
	"context"
	"sync"
	"sync/atomic"
	"time"
)

const (
	poolTTL        = 10 * time.Minute
	poolCheckEvery = 30 * time.Second
	poolBackoffMin = 5 * time.Second
	poolBackoffMax = 2 * time.Minute
)

type poolEntry struct {
	generation string
	validAt    time.Time
}

type identityPool struct {
	server  *Server
	mu      sync.Mutex
	entry   *poolEntry
	filling atomic.Bool
	backoff time.Duration
}

func newIdentityPool(s *Server) *identityPool {
	return &identityPool{server: s, backoff: poolBackoffMin}
}

func (p *identityPool) start() {
	for {
		if _, _, err := p.server.tokenGet(context.Background(), "/ready"); err == nil {
			break
		}
		time.Sleep(2 * time.Second)
	}
	p.fill()
	for {
		time.Sleep(poolCheckEvery)
		p.mu.Lock()
		expired := p.entry != nil && time.Since(p.entry.validAt) > poolTTL
		empty := p.entry == nil
		p.mu.Unlock()
		if expired {
			p.mu.Lock()
			p.entry = nil
			p.mu.Unlock()
			p.server.Log.Info("pool_expired")
		}
		if expired || empty {
			p.fill()
		}
	}
}

// take returns a pre-validated generation and removes it from the pool.
func (p *identityPool) take() (string, bool) {
	p.mu.Lock()
	defer p.mu.Unlock()
	if p.entry == nil || time.Since(p.entry.validAt) > poolTTL {
		p.entry = nil
		return "", false
	}
	gen := p.entry.generation
	p.entry = nil
	go p.fill()
	return gen, true
}

// fill validates one candidate and stores it. Serialized via atomic bool; shared with hunt via acceptance.candidateMu.
func (p *identityPool) fill() {
	if !p.filling.CompareAndSwap(false, true) {
		return
	}
	defer p.filling.Store(false)

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Minute)
	defer cancel()

	p.server.acceptance.candidateMu.Lock()
	generation, err := p.server.Sabr.Token().Candidate(ctx)
	var accepted bool
	if err == nil {
		accepted = p.server.acceptance.passes(ctx, referenceVideo, generation)
	}
	p.server.acceptance.candidateMu.Unlock()

	if err != nil {
		p.server.Log.Warn("pool_fill_candidate", "err", err)
		p.growBackoff()
		return
	}
	if accepted {
		p.mu.Lock()
		p.entry = &poolEntry{generation: generation, validAt: time.Now()}
		p.mu.Unlock()
		p.backoff = poolBackoffMin
		p.server.Log.Info("pool_filled", "generation", generation)
	} else {
		p.server.Log.Warn("pool_fill_rejected", "generation", generation)
		p.growBackoff()
		time.Sleep(p.backoff)
	}
}

func (p *identityPool) growBackoff() {
	p.backoff = min(p.backoff*2, poolBackoffMax)
}

func (p *identityPool) ready() int {
	p.mu.Lock()
	defer p.mu.Unlock()
	if p.entry != nil && time.Since(p.entry.validAt) <= poolTTL {
		return 1
	}
	return 0
}

func (p *identityPool) status() map[string]any {
	return map[string]any{
		"size":       1,
		"ready":      p.ready(),
		"ttlSeconds": int(poolTTL.Seconds()),
		"filling":    p.filling.Load(),
	}
}
