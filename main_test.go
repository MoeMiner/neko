package main

import (
	"bytes"
	"crypto/sha256"
	"encoding/json"
	"net/http/httptest"
	"strconv"
	"testing"
	"time"

	"github.com/MoeMiner/neko/internal/wire"
)

func TestLoginWindow(t *testing.T) {
	s := server{signingKey: randBytes(), usedProofs: map[string]int64{}}
	challengeStatus := func(ip string) int {
		r := httptest.NewRequest("POST", "/challenge", nil)
		r.RemoteAddr = ip + ":12345"
		r.Header.Set("Content-Type", "application/octet-stream")
		w := httptest.NewRecorder()
		s.api(w, r)
		return w.Code
	}
	const first = "192.0.2.1"
	const second = "192.0.2.2"
	now := time.Now()
	for range 8 {
		s.failures = append(s.failures, failure{first, now})
	}
	if challengeStatus(first) != 429 || challengeStatus(second) != 200 {
		t.Fatal("expected an isolated IP limit")
	}
	for range 92 {
		s.failures = append(s.failures, failure{first, now})
	}
	if challengeStatus(second) != 429 {
		t.Fatal("expected the site-wide limit")
	}
	for i := range s.failures {
		s.failures[i].at = now.Add(-11 * time.Minute)
	}
	if challengeStatus(first) != 200 || len(s.failures) != 0 {
		t.Fatal("old failures must expire")
	}
}

func TestAdminActionsRequireAdminSession(t *testing.T) {
	for _, action := range []string{"author", "video", "deleteAuthor", "deleteVideo", "stats", "authors"} {
		if _, err := (&server{}).run(request{Action: action}, false); err != forbidden {
			t.Errorf("ordinary viewer could access %s", action)
		}
	}
}

func solve(id string) int {
	for i := 0; ; i++ {
		sum := sha256.Sum256([]byte(id + ":" + strconv.Itoa(i)))
		if sum[0] == 0 && sum[1] < 4 {
			return i
		}
	}
}

func TestSignedChallenge(t *testing.T) {
	s := server{signingKey: randBytes(), usedProofs: map[string]int64{}}
	const ip = "192.0.2.1"
	now := time.Now()
	id := s.issueChallenge(ip, now)
	nonce := solve(id)
	for range 4100 {
		r := httptest.NewRequest("POST", "/challenge", nil)
		w := httptest.NewRecorder()
		s.auth(w, r)
		if w.Code != 200 {
			t.Fatal("unexpected issuance limit")
		}
	}
	if len(s.usedProofs) != 0 {
		t.Fatal("issuance must be stateless")
	}
	if s.consumeProof(id, "192.0.2.2", nonce, now) || s.consumeProof(id, ip, nonce, now.Add(2*time.Minute)) {
		t.Fatal("accepted wrong IP or expired challenge")
	}
	other := server{signingKey: randBytes(), usedProofs: map[string]int64{}}
	if other.consumeProof(id, ip, nonce, now) {
		t.Fatal("accepted another process's signature")
	}
	if !s.consumeProof(id, ip, nonce, now) || s.consumeProof(id, ip, nonce, now) {
		t.Fatal("challenge must be single use")
	}
	later := now.Add(3 * time.Minute)
	next := s.issueChallenge(ip, later)
	if !s.consumeProof(next, ip, solve(next), later) || len(s.usedProofs) != 1 {
		t.Fatal("expired proof was not removed")
	}
}

func TestConcurrentLoginConsumesOnce(t *testing.T) {
	s := server{signingKey: randBytes(), usedProofs: map[string]int64{}}
	const ip = "192.0.2.1"
	id := s.issueChallenge(ip, time.Now())
	body, _ := json.Marshal(map[string]any{"nonce": solve(id), "password": "wrong"})
	wire.Derive(id).Mask(body)
	results := make(chan int, 8)
	for range 8 {
		go func() {
			r := httptest.NewRequest("POST", "/login", bytes.NewReader(body))
			r.RemoteAddr = ip + ":12345"
			r.Header.Set("X-Challenge", id)
			w := httptest.NewRecorder()
			s.auth(w, r)
			results <- w.Code
		}()
	}
	codes := map[int]int{}
	for range 8 {
		codes[<-results]++
	}
	if codes[403] != 1 || codes[400] != 7 || len(s.failures) != 1 {
		t.Fatalf("unexpected results: %v", codes)
	}
}
