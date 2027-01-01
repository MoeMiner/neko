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
