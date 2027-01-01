package main

// OAuth device flow of the YouTube TV client, run here without the TypeType token service. The session lives in
// memory only: this is a test bench, and a restart disconnects.

import (
	"bytes"
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"sync"
	"time"
)

// Copied from TypeType-Token/src/device-auth.ts: these identify the public TV client.
const (
	deviceCodeURL   = "https://www.youtube.com/o/oauth2/device/code"
	tokenURL        = "https://www.youtube.com/o/oauth2/token"
	revokeURL       = "https://oauth2.googleapis.com/revoke"
	oauthClientID   = "861556708454-d6dlm3lh05idd8npek18k6be8ba3oc68.apps.googleusercontent.com"
	oauthSecret     = "SboVhoG9s0rNafixCSGGKXAT"
	oauthScope      = "http://gdata.youtube.com https://www.googleapis.com/auth/youtube-paid-content"
	oauthModelName  = "ytlr::"
	deviceGrantType = "http://oauth.net/grant_type/device/1.0"
)

const (
	accountsListURL = "https://www.youtube.com/youtubei/v1/account/accounts_list"
	deviceVerifyURL = "https://www.google.com/device"
)

type oauthSession struct {
	mu           sync.Mutex
	accessToken  string
	refreshToken string
	expiresAt    time.Time
	email        string // from /youtubei/v1/account/accounts_list if available
	channelName  string // idem
	channelThumb string // idem
	connected    bool
}

type devicePending struct {
	deviceCode string
	userCode   string
	verifyURL  string
	expiresAt  time.Time
	interval   time.Duration
	nextPoll   time.Time
}

// pendingMu is always taken before session.mu.
var (
	session     oauthSession
	pending     *devicePending
	pendingMu   sync.Mutex
	refreshOnce sync.Once
	oauthClient = &http.Client{Timeout: 10 * time.Second}
)

type tokenReply struct {
	AccessToken  string `json:"access_token"`
	RefreshToken string `json:"refresh_token"`
	ExpiresIn    int    `json:"expires_in"`
	Error        string `json:"error"`
}

func (t tokenReply) expiry() time.Time {
	seconds := t.ExpiresIn
	if seconds <= 0 {
		seconds = 3600
	}
	return time.Now().Add(time.Duration(seconds) * time.Second)
}

func authStartHandler(w http.ResponseWriter, r *http.Request) {
	pendingMu.Lock()
	defer pendingMu.Unlock()
	if status, ok := connectedStatus(); ok {
		writeAuth(w, status)
		return
	}
	if pending != nil && time.Now().Before(pending.expiresAt) {
		writeAuth(w, pendingStatus(pending))
		return
	}
	id := make([]byte, 16)
	if _, err := rand.Read(id); err != nil {
		http.Error(w, "device id generation failed", http.StatusInternalServerError)
		return
	}
	var reply struct {
		DeviceCode string `json:"device_code"`
		UserCode   string `json:"user_code"`
		ExpiresIn  int    `json:"expires_in"`
		Interval   int    `json:"interval"`
	}
	code, err := postForm(r.Context(), deviceCodeURL, url.Values{
		"client_id": {oauthClientID}, "device_id": {hex.EncodeToString(id)}, "model_name": {oauthModelName}, "scope": {oauthScope},
	}, &reply)
	if err != nil || code != http.StatusOK || reply.DeviceCode == "" || reply.UserCode == "" {
		http.Error(w, "device code request rejected", http.StatusBadGateway)
		return
	}
	lifetime := reply.ExpiresIn
	if lifetime <= 0 || lifetime > 1800 {
		lifetime = 1800
	}
	interval := time.Duration(min(max(reply.Interval, 5), 60)) * time.Second
	now := time.Now()
	pending = &devicePending{
		deviceCode: reply.DeviceCode,
		userCode:   reply.UserCode,
		verifyURL:  deviceVerifyURL,
		expiresAt:  now.Add(time.Duration(lifetime) * time.Second),
		interval:   interval,
		nextPoll:   now.Add(interval),
	}
	writeAuth(w, pendingStatus(pending))
}

func authPollHandler(w http.ResponseWriter, r *http.Request) {
	// Held across the exchange so that one device code is never redeemed twice.
	pendingMu.Lock()
	defer pendingMu.Unlock()
	if status, ok := connectedStatus(); ok {
		writeAuth(w, status)
		return
	}
	now := time.Now()
	if pending == nil || !now.Before(pending.expiresAt) {
		pending = nil
		writeAuth(w, map[string]any{"status": "expired"})
		return
	}
	if now.Before(pending.nextPoll) {
		writeAuth(w, map[string]any{"status": "slow_down"})
		return
	}
	pending.nextPoll = now.Add(pending.interval)
	var reply tokenReply
	// A page that closes mid-exchange must not lose the tokens Google has just issued.
	code, err := postForm(context.WithoutCancel(r.Context()), tokenURL, url.Values{
		"code": {pending.deviceCode}, "client_id": {oauthClientID}, "client_secret": {oauthSecret}, "grant_type": {deviceGrantType},
	}, &reply)
	if code == 0 {
		// No answer at all: the code is still good.
		http.Error(w, fmt.Sprintf("token request failed: %v", err), http.StatusBadGateway)
		return
	}
	if code == http.StatusOK && reply.AccessToken != "" {
		pending = nil
		session.mu.Lock()
		session.accessToken, session.refreshToken, session.expiresAt = reply.AccessToken, reply.RefreshToken, reply.expiry()
		session.connected = true
		session.mu.Unlock()
		refreshOnce.Do(func() { go refreshLoop() })
		fetchAccountInfo(context.WithoutCancel(r.Context()))
		status, _ := connectedStatus()
		writeAuth(w, status)
		return
	}
	switch reply.Error {
	case "authorization_pending":
		writeAuth(w, map[string]any{"status": "pending"})
	case "slow_down":
		pending.interval = min(pending.interval+5*time.Second, time.Minute)
		pending.nextPoll = now.Add(pending.interval)
		writeAuth(w, map[string]any{"status": "slow_down"})
	case "access_denied":
		pending = nil
		writeAuth(w, map[string]any{"status": "denied"})
	default:
		pending = nil
		writeAuth(w, map[string]any{"status": "expired"})
	}
}

func authStatusHandler(w http.ResponseWriter, _ *http.Request) {
	status, ok := connectedStatus()
	if !ok {
		status = map[string]any{"status": "disconnected"}
	}
	writeAuth(w, status)
}

func authLogoutHandler(w http.ResponseWriter, r *http.Request) {
	pendingMu.Lock()
	defer pendingMu.Unlock()
	session.mu.Lock()
	refresh := session.refreshToken
	clearSession()
	session.mu.Unlock()
	pending = nil
	if refresh != "" {
		revoke(context.WithoutCancel(r.Context()), refresh)
	}
	writeAuth(w, map[string]any{"status": "disconnected"})
}

// revoke is best effort: the local session is already gone.
func revoke(ctx context.Context, token string) {
	body := bytes.NewBufferString(url.Values{"token": {token}}.Encode())
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, revokeURL, body)
	if err != nil {
		return
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	res, err := oauthClient.Do(req)
	if err != nil {
		return
	}
	defer res.Body.Close()
	_, _ = io.Copy(io.Discard, io.LimitReader(res.Body, 64<<10))
}

func refreshLoop() {
	ticker := time.NewTicker(time.Minute)
	defer ticker.Stop()
	for range ticker.C {
		refreshSession()
	}
}

func refreshSession() {
	session.mu.Lock()
	connected, refresh, expiresAt := session.connected, session.refreshToken, session.expiresAt
	session.mu.Unlock()
	if !connected || time.Until(expiresAt) >= 5*time.Minute {
		return
	}
	var reply tokenReply
	code, err := postForm(context.Background(), tokenURL, url.Values{
		"refresh_token": {refresh}, "client_id": {oauthClientID}, "client_secret": {oauthSecret}, "grant_type": {"refresh_token"},
	}, &reply)
	session.mu.Lock()
	defer session.mu.Unlock()
	// A logout or a new login happened during the request.
	if session.refreshToken != refresh {
		return
	}
	if err != nil || code != http.StatusOK || reply.AccessToken == "" {
		clearSession()
		return
	}
	session.accessToken, session.expiresAt = reply.AccessToken, reply.expiry()
	if reply.RefreshToken != "" {
		session.refreshToken = reply.RefreshToken
	}
}

// fetchAccountInfo fills the name, e-mail and photo. A failure leaves them empty and the session connected.
func fetchAccountInfo(ctx context.Context) {
	session.mu.Lock()
	access := session.accessToken
	session.mu.Unlock()
	var reply any
	code, err := postJSON(ctx, accountsListURL, access, map[string]any{
		"context": map[string]any{"client": map[string]string{"clientName": "TVHTML5", "clientVersion": "7.20260901.15.00"}},
	}, &reply)
	if err != nil || code != http.StatusOK {
		return
	}
	account := selectedAccount(reply)
	session.mu.Lock()
	defer session.mu.Unlock()
	if session.accessToken != access {
		return
	}
	session.channelName = textOf(account["accountName"])
	session.channelThumb = lastThumbnail(account["accountPhoto"])
	session.email = textOf(findKey(reply, "email"))
}

// selectedAccount returns the accountItem marked as selected, else the first one.
func selectedAccount(reply any) map[string]any {
	var first, selected map[string]any
	var walk func(any)
	walk = func(node any) {
		switch v := node.(type) {
		case map[string]any:
			if _, ok := v["accountName"]; ok {
				if first == nil {
					first = v
				}
				if chosen, _ := v["isSelected"].(bool); chosen && selected == nil {
					selected = v
				}
			}
			for _, child := range v {
				walk(child)
			}
		case []any:
			for _, child := range v {
				walk(child)
			}
		}
	}
	walk(reply)
	if selected != nil {
		return selected
	}
	return first
}

// findKey returns the first value stored under key, at any depth.
func findKey(node any, key string) any {
	switch v := node.(type) {
	case map[string]any:
		if found, ok := v[key]; ok {
			return found
		}
		for _, child := range v {
			if found := findKey(child, key); found != nil {
				return found
			}
		}
	case []any:
		for _, child := range v {
			if found := findKey(child, key); found != nil {
				return found
			}
		}
	}
	return nil
}

// textOf reads an InnerTube text, either {"simpleText":…} or {"runs":[{"text":…}]}.
func textOf(node any) string {
	v, _ := node.(map[string]any)
	if s, ok := v["simpleText"].(string); ok {
		return s
	}
	var out string
	runs, _ := v["runs"].([]any)
	for _, run := range runs {
		part, _ := run.(map[string]any)
		text, _ := part["text"].(string)
		out += text
	}
	return out
}

// lastThumbnail returns the largest picture, which InnerTube lists last.
func lastThumbnail(node any) string {
	v, _ := node.(map[string]any)
	list, _ := v["thumbnails"].([]any)
	if len(list) == 0 {
		return ""
	}
	last, _ := list[len(list)-1].(map[string]any)
	s, _ := last["url"].(string)
	return s
}

// postJSON posts body as JSON and decodes the reply into out. The status is 0 when nothing answered.
func postJSON(ctx context.Context, target, bearer string, body, out any) (int, error) {
	raw, err := json.Marshal(body)
	if err != nil {
		return 0, err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, target, bytes.NewReader(raw))
	if err != nil {
		return 0, err
	}
	req.Header.Set("Content-Type", "application/json")
	if bearer != "" {
		req.Header.Set("Authorization", "Bearer "+bearer)
	}
	res, err := oauthClient.Do(req)
	if err != nil {
		return 0, err
	}
	defer res.Body.Close()
	if err := json.NewDecoder(io.LimitReader(res.Body, 1<<20)).Decode(out); err != nil {
		return res.StatusCode, fmt.Errorf("decode reply: %w", err)
	}
	return res.StatusCode, nil
}

// postForm posts form-encoded values and decodes the JSON reply. Google OAuth endpoints require form encoding.
func postForm(ctx context.Context, target string, vals url.Values, out any) (int, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, target, bytes.NewBufferString(vals.Encode()))
	if err != nil {
		return 0, err
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	res, err := oauthClient.Do(req)
	if err != nil {
		return 0, err
	}
	defer res.Body.Close()
	if err := json.NewDecoder(io.LimitReader(res.Body, 1<<20)).Decode(out); err != nil {
		return res.StatusCode, fmt.Errorf("decode reply: %w", err)
	}
	return res.StatusCode, nil
}

// clearSession needs session.mu held.
func clearSession() {
	session.accessToken, session.refreshToken, session.expiresAt = "", "", time.Time{}
	session.email, session.channelName, session.channelThumb = "", "", ""
	session.connected = false
}

// accessToken returns the current Bearer token, empty when disconnected. Thread-safe.
func accessToken() string {
	session.mu.Lock()
	defer session.mu.Unlock()
	if !session.connected || time.Now().After(session.expiresAt) {
		return ""
	}
	return session.accessToken
}

func authBrief() map[string]any {
	session.mu.Lock()
	defer session.mu.Unlock()
	if !session.connected {
		return map[string]any{"connected": false}
	}
	return map[string]any{"connected": true, "email": session.email, "channel": session.channelName}
}

func connectedStatus() (map[string]any, bool) {
	session.mu.Lock()
	defer session.mu.Unlock()
	if !session.connected {
		return nil, false
	}
	return map[string]any{"status": "connected", "email": session.email, "channelName": session.channelName,
		"channelThumb": session.channelThumb, "expiresAt": session.expiresAt.UnixMilli()}, true
}

func pendingStatus(p *devicePending) map[string]any {
	return map[string]any{"status": "pending", "userCode": p.userCode, "verificationUrl": p.verifyURL,
		"expiresAt": p.expiresAt.UnixMilli()}
}

func writeAuth(w http.ResponseWriter, body any) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	_ = json.NewEncoder(w).Encode(body)
}
