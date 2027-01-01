package main

import (
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"database/sql"
	"encoding/base64"
	"encoding/json"
	"errors"
	"io"
	"log"
	"net"
	"net/http"
	"os"
	"strconv"
	"sync"
	"time"

	"github.com/MoeMiner/neko/internal/wire"
	_ "modernc.org/sqlite"
)

type server struct {
	db           *sql.DB
	trustedProxy net.IP
	text, video  wire.Key
	admin, user  [32]byte
	mu           sync.Mutex
	challenges   map[string]challenge
	sessions     map[string]session
	failures     []failure
}
type challenge struct {
	ip      string
	expires time.Time
}
type session struct {
	Admin   bool
	Expires int64
}
type failure struct {
	ip string
	at time.Time
}

func randomID() string  { return base64.RawURLEncoding.EncodeToString(randBytes()) }
func randBytes() []byte { b := make([]byte, 32); rand.Read(b); return b }

func (s *server) auth(w http.ResponseWriter, r *http.Request) {
	ip, _, _ := net.SplitHostPort(r.RemoteAddr)
	if s.trustedProxy != nil && s.trustedProxy.Equal(net.ParseIP(ip)) {
		if client := net.ParseIP(r.Header.Get("X-Real-IP")); client != nil {
			ip = client.String()
		}
	}
	id := r.Header.Get("X-Challenge")
	key := wire.Derive(id)
	var input struct {
		Password string
		Nonce    int
	}
	if r.URL.Path == "/login" && !read(w, r, key, 4096, &input) {
		return
	}
	now := time.Now()
	s.mu.Lock()
	defer s.mu.Unlock()
	recent := s.failures[:0]
	count := 0
	for _, f := range s.failures {
		if now.Sub(f.at) < 10*time.Minute {
			recent = append(recent, f)
			if f.ip == ip {
				count++
			}
		}
	}
	s.failures = recent
	if count >= 8 || len(recent) >= 100 {
		w.WriteHeader(429)
		return
	}
	if r.URL.Path == "/challenge" {
		pending := 0
		var oldest string
		for id, c := range s.challenges {
			if !now.Before(c.expires) {
				delete(s.challenges, id)
				continue
			}
			if c.ip == ip {
				pending++
			}
			if oldest == "" || c.expires.Before(s.challenges[oldest].expires) {
				oldest = id
			}
		}
		if pending >= 32 {
			w.WriteHeader(429)
			return
		}
		if len(s.challenges) >= 4096 {
			delete(s.challenges, oldest)
		}
		id := randomID()
		s.challenges[id] = challenge{ip, now.Add(2 * time.Minute)}
		w.Write([]byte(id))
		return
	}
	c, ok := s.challenges[id]
	if !ok || ip != c.ip || now.After(c.expires) {
		w.WriteHeader(400)
		return
	}
	delete(s.challenges, id)
	sum := sha256.Sum256([]byte(id + ":" + strconv.Itoa(input.Nonce)))
	if sum[0] != 0 || sum[1] >= 4 {
		w.WriteHeader(400)
		return
	}
	password := sha256.Sum256([]byte(input.Password))
	admin := subtle.ConstantTimeCompare(password[:], s.admin[:])
	user := subtle.ConstantTimeCompare(password[:], s.user[:])
	if admin|user == 0 {
		s.failures = append(s.failures, failure{ip, now})
		w.WriteHeader(403)
		return
	}
	if err := s.record("login", 0); err != nil {
		w.WriteHeader(500)
		return
	}
	for id, v := range s.sessions {
		if now.Unix() >= v.Expires {
			delete(s.sessions, id)
		}
	}
	token := randomID()
	v := session{admin == 1, now.Add(24 * time.Hour).Unix()}
	s.sessions[token] = v
	http.SetCookie(w, cookie(r, token, 86400))
	s.bootstrap(w, key, v)
}

func secureSite(r *http.Request) bool {
	return r.TLS != nil || os.Getenv("SECURE_COOKIE") == "true"
}

func cookie(r *http.Request, value string, age int) *http.Cookie {
	return &http.Cookie{Name: "neko", Value: value, Path: "/", HttpOnly: true, SameSite: http.SameSiteStrictMode, Secure: secureSite(r), MaxAge: age}
}
func read(w http.ResponseWriter, r *http.Request, key wire.Key, max int64, dest any) bool {
	b, err := io.ReadAll(http.MaxBytesReader(w, r.Body, max))
	if err == nil {
		plain := key.Mask(b)
		if json.Unmarshal(plain, dest) == nil {
			return true
		}
	}
	w.WriteHeader(400)
	return false
}
func reply(w http.ResponseWriter, key wire.Key, v any) {
	b, err := json.Marshal(v)
	if err != nil {
		w.WriteHeader(500)
		return
	}
	w.Write(key.Mask(b))
}
func (s *server) bootstrap(w http.ResponseWriter, k wire.Key, v session) {
	reply(w, k, map[string]any{"admin": v.Admin, "text": s.text[:], "video": s.video[:]})
}
func (s *server) api(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Content-Type", "application/octet-stream")
	if r.Method != "POST" || r.Header.Get("Content-Type") != "application/octet-stream" {
		w.WriteHeader(400)
		return
	}
	switch r.URL.Path {
	case "/challenge", "/login":
		s.auth(w, r)
		return
	}
	c, err := r.Cookie("neko")
	if err != nil {
		w.WriteHeader(401)
		return
	}
	s.mu.Lock()
	v, ok := s.sessions[c.Value]
	if r.URL.Path == "/logout" {
		delete(s.sessions, c.Value)
	}
	s.mu.Unlock()
	if !ok || time.Now().Unix() >= v.Expires {
		w.WriteHeader(401)
		return
	}
	switch r.URL.Path {
	case "/logout":
		http.SetCookie(w, cookie(r, "", -1))
		return
	case "/session":
		b, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 32))
		if err != nil || len(b) != 32 {
			w.WriteHeader(400)
			return
		}
		s.bootstrap(w, wire.Key(b), v)
		return
	case "/api":
		var q request
		if !read(w, r, s.text, 12<<20, &q) {
			return
		}
		q.secure = secureSite(r)
		result, err := s.run(q, v.Admin)
		if errors.Is(err, forbidden) {
			w.WriteHeader(403)
			return
		}
		if err != nil {
			w.WriteHeader(422)
			return
		}
		if cover, ok := result.([]byte); ok {
			w.Write(s.text.Mask(cover))
			return
		}
		reply(w, s.text, result)
	default:
		w.WriteHeader(404)
	}
}

func main() {
	if err := os.MkdirAll("data", 0700); err != nil {
		log.Fatal(err)
	}
	db, err := sql.Open("sqlite", "data/neko.db")
	if err != nil {
		log.Fatal(err)
	}
	db.SetMaxOpenConns(1)
	if _, err = db.Exec(schema); err != nil {
		log.Fatal(err)
	}
	seen := map[string]bool{}
	secret := func(name string) string {
		x := os.Getenv(name)
		if x == "" || seen[x] {
			log.Fatal("missing or duplicate setting: ", name)
		}
		seen[x] = true
		return x
	}
	s := &server{
		db:           db,
		trustedProxy: net.ParseIP(os.Getenv("TRUSTED_PROXY_IP")),
		text:         wire.Derive(secret("TEXT_KEY")),
		video:        wire.Derive(secret("VIDEO_KEY")),
		admin:        sha256.Sum256([]byte(secret("ADMIN_PASSWORD"))),
		user:         sha256.Sum256([]byte(secret("USER_PASSWORD"))),
		sessions:     map[string]session{},
		challenges:   map[string]challenge{},
	}
	mux := http.NewServeMux()
	mux.HandleFunc("POST /", s.api)
	mux.Handle("GET /", http.FileServer(http.Dir("web/dist")))
	srv := http.Server{Addr: ":8080", Handler: http.NewCrossOriginProtection().Handler(mux), ReadTimeout: 45 * time.Second, WriteTimeout: 60 * time.Second, IdleTimeout: 90 * time.Second}
	log.Fatal(srv.ListenAndServe())
}
