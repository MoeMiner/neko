package main

import (
	"bytes"
	"database/sql"
	"encoding/json"
	"errors"
	"image"
	"image/jpeg"
	_ "image/png"
	"net"
	"net/url"
	"strings"
	"time"

	"golang.org/x/image/draw"
	_ "golang.org/x/image/webp"
)

const schema = `
PRAGMA foreign_keys=ON;
PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS authors(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT UNIQUE NOT NULL);
CREATE TABLE IF NOT EXISTS videos(id INTEGER PRIMARY KEY AUTOINCREMENT,title TEXT,url TEXT,description TEXT,tags TEXT,author INTEGER REFERENCES authors(id),cover BLOB NOT NULL,created INTEGER);
CREATE TABLE IF NOT EXISTS comments(id INTEGER PRIMARY KEY,video INTEGER REFERENCES videos(id) ON DELETE CASCADE,body TEXT,created INTEGER,admin INTEGER);
CREATE INDEX IF NOT EXISTS discussion ON comments(video,id);
CREATE TABLE IF NOT EXISTS events(hour INTEGER,kind TEXT,video INTEGER,total INTEGER,PRIMARY KEY(hour,kind,video));
CREATE INDEX IF NOT EXISTS views ON events(video,kind);
`

var forbidden = errors.New("forbidden")
var invalid = errors.New("invalid")

type request struct {
	secure                                      bool
	Action, Name, Title, URL, Description, Body string
	ID, Author                                  int64
	Tags                                        []string
	Cover                                       []byte
}
type row = map[string]any

func (s *server) query(statement string, args ...any) ([]row, error) {
	rows, err := s.db.Query(statement, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	cols, err := rows.Columns()
	if err != nil {
		return nil, err
	}
	out := []row{}
	for rows.Next() {
		values := make([]any, len(cols))
		ptrs := make([]any, len(cols))
		for i := range values {
			ptrs[i] = &values[i]
		}
		if err := rows.Scan(ptrs...); err != nil {
			return nil, err
		}
		item := row{}
		for i, name := range cols {
			item[name] = values[i]
		}
		out = append(out, item)
	}
	return out, rows.Err()
}
func (s *server) record(kind string, id int64) error {
	return s.change(`INSERT INTO events SELECT ?,?,?,1 WHERE ?='login' OR EXISTS(SELECT 1 FROM videos WHERE id=?)
 ON CONFLICT(hour,kind,video) DO UPDATE SET total=total+1`, time.Now().Unix()/3600, kind, id, kind, id)
}
func (s *server) change(statement string, args ...any) error {
	res, err := s.db.Exec(statement, args...)
	if err != nil {
		return err
	}
	n, err := res.RowsAffected()
	if n == 0 {
		return sql.ErrNoRows
	}
	return err
}
func (s *server) run(q request, admin bool) (any, error) {
	switch q.Action {
	case "videos":
		return s.query(`SELECT v.id,v.title,v.url,v.description,v.tags,v.author,a.name,v.created,
 coalesce((SELECT sum(total) FROM events WHERE video=v.id AND kind='view'),0) views
 FROM videos v JOIN authors a ON a.id=v.author ORDER BY v.id DESC`)
	case "cover":
		var cover []byte
		err := s.db.QueryRow("SELECT cover FROM videos WHERE id=?", q.ID).Scan(&cover)
		return cover, err
	case "view":
		return nil, s.record("view", q.ID)
	case "comments":
		return s.query("SELECT body,created,admin FROM comments WHERE video=? ORDER BY id DESC", q.ID)
	case "comment":
		body := strings.TrimSpace(q.Body)
		if body == "" || len(body) > 6000 {
			return nil, invalid
		}
		return nil, s.change("INSERT INTO comments(video,body,created,admin) VALUES(?,?,?,?)", q.ID, body, time.Now().Unix(), admin)
	}
	if !admin {
		return nil, forbidden
	}
	switch q.Action {
	case "stats":
		return s.query("SELECT hour,kind,video,total FROM events WHERE hour>=? ORDER BY hour DESC", time.Now().Unix()/3600-24*30+1)
	case "authors":
		return s.query("SELECT id,name FROM authors ORDER BY id DESC")
	case "author":
		name := strings.TrimSpace(q.Name)
		if name == "" || len(name) > 240 {
			return nil, invalid
		}
		if q.ID == 0 {
			return nil, s.change("INSERT INTO authors(name) VALUES(?)", name)
		}
		return nil, s.change("UPDATE authors SET name=? WHERE id=?", name, q.ID)
	case "deleteAuthor":
		return nil, s.change("DELETE FROM authors WHERE id=?", q.ID)
	case "deleteVideo":
		return nil, s.change("DELETE FROM videos WHERE id=?", q.ID)
	case "video":
		return nil, s.save(q)
	}
	return nil, invalid
}

func (s *server) save(q request) error {
	u, err := url.Parse(q.URL)
	title := strings.TrimSpace(q.Title)
	if err != nil || u.Hostname() == "" || (u.Scheme != "https" && u.Scheme != "http") || title == "" || len(title) > 600 || len(q.Description) > 30000 || len(q.Tags) > 40 || len(q.URL) > 4096 {
		return invalid
	}
	if q.secure && u.Scheme == "http" && !strings.EqualFold(u.Hostname(), "localhost") && !net.ParseIP(u.Hostname()).IsLoopback() {
		return invalid
	}
	tags := []string{}
	seen := map[string]bool{}
	for _, t := range q.Tags {
		t = strings.TrimSpace(t)
		if len(t) > 120 {
			return invalid
		}
		if t != "" && !seen[t] {
			tags = append(tags, t)
			seen[t] = true
		}
	}
	encoded, _ := json.Marshal(tags)
	var cover []byte
	if len(q.Cover) > 0 {
		cover, err = compress(q.Cover)
		if err != nil {
			return err
		}
	}
	if q.ID == 0 {
		if len(cover) == 0 {
			return invalid
		}
		return s.change("INSERT INTO videos(title,url,description,tags,author,cover,created) VALUES(?,?,?,?,?,?,?)", title, q.URL, q.Description, string(encoded), q.Author, cover, time.Now().Unix())
	}
	return s.change("UPDATE videos SET title=?,url=?,description=?,tags=?,author=?,cover=coalesce(?,cover) WHERE id=?", title, q.URL, q.Description, string(encoded), q.Author, cover, q.ID)
}

func compress(b []byte) ([]byte, error) {
	cfg, _, err := image.DecodeConfig(bytes.NewReader(b))
	if err != nil || cfg.Width <= 0 || cfg.Height <= 0 || cfg.Width > 16384 || cfg.Height > 16384 || cfg.Width*cfg.Height > 24000000 {
		return nil, invalid
	}
	src, _, err := image.Decode(bytes.NewReader(b))
	if err != nil {
		return nil, err
	}
	w, h := cfg.Width, cfg.Height
	if m := max(w, h); m > 960 {
		dst := image.NewRGBA(image.Rect(0, 0, max(1, w*960/m), max(1, h*960/m)))
		draw.ApproxBiLinear.Scale(dst, dst.Bounds(), src, src.Bounds(), draw.Src, nil)
		src = dst
	}
	var out bytes.Buffer
	err = jpeg.Encode(&out, src, &jpeg.Options{Quality: 82})
	return out.Bytes(), err
}
