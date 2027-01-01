package main

import (
	"net/http/httptest"
	"testing"
	"time"
)

func TestLoginWindow(t *testing.T) {
	s := server{challenges: map[string]challenge{}}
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

func TestChallengeIsolation(t *testing.T) {
	s := server{challenges: map[string]challenge{}}
	issue := func(ip string) int {
		r := httptest.NewRequest("POST", "/challenge", nil)
		r.RemoteAddr = ip + ":12345"
		w := httptest.NewRecorder()
		s.auth(w, r)
		return w.Code
	}
	for range 32 {
		if issue("192.0.2.1") != 200 {
			t.Fatal("expected challenge")
		}
	}
	if issue("192.0.2.1") != 429 || issue("192.0.2.2") != 200 {
		t.Fatal("pending challenges must be limited per IP")
	}
}

func TestFullPoolPreservesActiveChallenges(t *testing.T) {
	s := server{challenges: map[string]challenge{}}
	deadline := time.Now().Add(time.Minute)
	for range 4095 {
		s.challenges[randomID()] = challenge{"192.0.2.1", deadline}
	}
	s.challenges["active"] = challenge{"192.0.2.3", deadline.Add(-time.Second)}
	r := httptest.NewRequest("POST", "/challenge", nil)
	r.RemoteAddr = "192.0.2.2:12345"
	w := httptest.NewRecorder()
	s.auth(w, r)
	if _, ok := s.challenges["active"]; !ok || w.Code != 429 {
		t.Fatal("full pool must retain active challenges")
	}
}
