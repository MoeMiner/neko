package main

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"database/sql"
	"encoding/base64"
	"encoding/binary"
	"encoding/json"
	"errors"
	"html/template"
	"io"
	"log"
	"net"
	"net/http"
	"net/url"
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
	signingKey   []byte
	usedProofs   map[string]int64
	sessions     map[string]session
	failures     []failure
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

// Tokens contain a random nonce, expiry and HMAC. Issuance allocates no server-side entry.
const challengePayload = 32 + 8

func (s *server) signature(payload []byte, ip string) []byte {
	mac := hmac.New(sha256.New, s.signingKey)
	mac.Write(payload)
	mac.Write([]byte(ip))
	return mac.Sum(nil)
}

func (s *server) issueChallenge(ip string, now time.Time) string {
	payload := binary.BigEndian.AppendUint64(randBytes(), uint64(now.Add(2*time.Minute).UnixMilli()))
	return base64.RawURLEncoding.EncodeToString(append(payload, s.signature(payload, ip)...))
}

// Caller holds mu across verification and consumption, including failed password attempts.
func (s *server) consumeProof(id, ip string, nonce int, now time.Time) bool {
	if len(id) != base64.RawURLEncoding.EncodedLen(challengePayload+sha256.Size) {
		return false
	}
	token, err := base64.RawURLEncoding.Strict().DecodeString(id)
	if err != nil || len(token) != challengePayload+sha256.Size {
		return false
	}
	payload := token[:challengePayload]
	if !hmac.Equal(token[challengePayload:], s.signature(payload, ip)) {
		return false
	}
	expires := int64(binary.BigEndian.Uint64(payload[32:]))
	if expires <= now.UnixMilli() {
		return false
	}
	if _, used := s.usedProofs[id]; used {
		return false
	}
	sum := sha256.Sum256([]byte(id + ":" + strconv.Itoa(nonce)))
	if sum[0] != 0 || sum[1] >= 4 {
		return false
	}
	for proof, deadline := range s.usedProofs {
		if deadline <= now.UnixMilli() {
			delete(s.usedProofs, proof)
		}
	}
	s.usedProofs[id] = expires
	return true
}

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
	s.mu.Lock()
	defer s.mu.Unlock()
	now := time.Now()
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
		w.Write([]byte(s.issueChallenge(ip, now)))
		return
	}
	if !s.consumeProof(id, ip, input.Nonce, now) {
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
		limit := int64(12 << 20)
		if v.Admin {
			limit = 24 << 20 // Two base64-encoded author images.
		}
		if !read(w, r, s.text, limit, &q) {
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

// Link preview crawlers read the initial HTML without executing React.
func indexPage(page *template.Template, publicURL string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		origin := publicURL
		if origin == "" {
			scheme := "http"
			if secureSite(r) {
				scheme = "https"
			}
			origin = (&url.URL{Scheme: scheme, Host: r.Host}).String()
		}
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		if err := page.Execute(w, origin); err != nil {
			log.Print(err)
		}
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
	if err = initStore(db); err != nil {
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
		signingKey:   randBytes(),
		usedProofs:   map[string]int64{},
	}
	page, err := template.ParseFiles("web/dist/index.html")
	if err != nil {
		log.Fatal(err)
	}
	origin := os.Getenv("PUBLIC_URL")
	if origin != "" {
		u, err := url.Parse(origin)
		if err != nil || u.Hostname() == "" || (u.Scheme != "https" && u.Scheme != "http") || u.User != nil || (u.Path != "" && u.Path != "/") || u.RawQuery != "" || u.Fragment != "" {
			log.Fatal("PUBLIC_URL must be a site origin")
		}
		origin = u.Scheme + "://" + u.Host
	}
	mux := http.NewServeMux()
	mux.HandleFunc("GET /{$}", indexPage(page, origin))
	mux.HandleFunc("POST /", s.api)
	mux.Handle("GET /", http.FileServer(http.Dir("web/dist")))
	srv := http.Server{Addr: ":8080", Handler: http.NewCrossOriginProtection().Handler(mux), ReadTimeout: 45 * time.Second, WriteTimeout: 60 * time.Second, IdleTimeout: 90 * time.Second}
	log.Fatal(srv.ListenAndServe())
}
