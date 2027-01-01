package main

import (
	"bytes"
	"database/sql"
	"encoding/json"
	"image"
	"image/jpeg"
	"image/png"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/MoeMiner/neko/internal/wire"
)

func testDB(t *testing.T) *sql.DB {
	t.Helper()
	db, err := sql.Open("sqlite", ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	db.SetMaxOpenConns(1)
	t.Cleanup(func() { db.Close() })
	return db
}

func TestAuthorMigration(t *testing.T) {
	db := testDB(t)
	if _, err := db.Exec(schema + `
INSERT INTO authors(id,name) VALUES(7,'猫'),(9,'猫咪');
INSERT INTO videos(author,cover) VALUES(7,x'0102');`); err != nil {
		t.Fatal(err)
	}
	s := server{db: db}
	if err := initStore(db); err != nil {
		t.Fatal(err)
	}
	if err := s.saveAuthor(request{ID: 7, Name: "猫", Username: new("Neko"), Description: "视频"}); err != nil {
		t.Fatal(err)
	}
	if err := initStore(db); err != nil {
		t.Fatal(err)
	}
	if err := s.saveAuthor(request{ID: 7, Name: "小猫"}); err != nil {
		t.Fatal(err)
	}
	list, err := s.run(request{Action: "authors"}, false)
	if err != nil {
		t.Fatal(err)
	}
	authors := list.([]row)
	if len(authors) != 2 || authors[0]["username"] != "author-9" || authors[1]["description"] != "视频" {
		t.Fatalf("unexpected authors: %v", authors)
	}
	videos, err := s.run(request{Action: "videos"}, false)
	if err != nil {
		t.Fatal(err)
	}
	v := videos.([]row)[0]
	if v["username"] != "neko" || v["name"] != "小猫" || v["author"] != int64(7) || v["avatar"] != int64(0) {
		t.Fatalf("unexpected video: %v", v)
	}
	if _, err := s.run(request{Action: "deleteAuthor", ID: 7}, true); err == nil {
		t.Fatal("deleted an author with videos")
	}
	cover, err := s.run(request{Action: "cover", ID: 1}, false)
	if err != nil || !bytes.Equal(cover.([]byte), []byte{1, 2}) {
		t.Fatalf("video cover: %v, %v", cover, err)
	}
}

func TestAuthorAPI(t *testing.T) {
	db := testDB(t)
	if err := initStore(db); err != nil {
		t.Fatal(err)
	}
	expiry := time.Now().Add(time.Hour).Unix()
	s := server{db: db, text: wire.Derive("test"), sessions: map[string]session{
		"viewer": {Expires: expiry}, "admin": {Admin: true, Expires: expiry},
	}}
	call := func(role string, fields row, status int) []byte {
		t.Helper()
		body, err := json.Marshal(fields)
		if err != nil {
			t.Fatal(err)
		}
		r := httptest.NewRequest("POST", "/api", bytes.NewReader(s.text.Mask(body)))
		r.Header.Set("Content-Type", "application/octet-stream")
		r.AddCookie(&http.Cookie{Name: "neko", Value: role})
		w := httptest.NewRecorder()
		s.api(w, r)
		if w.Code != status {
			t.Fatalf("%s %s: got %d, want %d", role, fields["action"], w.Code, status)
		}
		return s.text.Mask(w.Body.Bytes())
	}
	var buf bytes.Buffer
	if err := png.Encode(&buf, image.NewRGBA(image.Rect(0, 0, 2200, 100))); err != nil {
		t.Fatal(err)
	}
	create := row{"action": "author", "name": "视频作者", "username": "A_B-1", "description": "简介", "avatar": buf.Bytes(), "cover": buf.Bytes()}
	call("viewer", create, 403)
	call("admin", create, 200)
	call("admin", row{"action": "author", "id": 1, "name": "其他", "description": "缺用户名"}, 422)
	for _, username := range []string{"a_b-1", "", "@name", "a/b", strings.Repeat("a", 41)} {
		call("admin", row{"action": "author", "name": "其他", "username": username}, 422)
	}
	list := row{"action": "authors"}
	call("", list, 401)
	check := func(avatar, cover float64) {
		t.Helper()
		var profiles []row
		if err := json.Unmarshal(call("viewer", list, 200), &profiles); err != nil {
			t.Fatal(err)
		}
		if len(profiles) != 1 || profiles[0]["avatar"] != avatar || profiles[0]["cover"] != cover || profiles[0]["username"] != "a_b-1" || profiles[0]["description"] != "简介" {
			t.Fatalf("unexpected profiles: %v", profiles)
		}
	}
	check(1, 1)
	for kind, width := range map[string]int{"avatar": 512, "banner": 2048} {
		fields := row{"action": "cover", "id": 1, "kind": kind}
		call("", fields, 401)
		cfg, err := jpeg.DecodeConfig(bytes.NewReader(call("viewer", fields, 200)))
		if err != nil || cfg.Width != width {
			t.Fatalf("%s: %v, %v", kind, cfg, err)
		}
	}
	create["id"] = 1
	create["avatar"] = ""
	create["cover"] = []byte("broken")
	call("admin", create, 422)
	check(1, 1)
	delete(create, "cover")
	call("admin", create, 200)
	check(0, 1)
	create["avatar"] = nil
	create["cover"] = ""
	call("admin", create, 200)
	check(0, 0)
	call("viewer", row{"action": "cover", "kind": "avatar", "id": 1}, 422)
	call("viewer", row{"action": "cover", "kind": "unknown", "id": 1}, 422)
}
