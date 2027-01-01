import test from "node:test";
import assert from "node:assert/strict";
import {
  parseRoute,
  catalog,
  readLists,
  toggle,
  selectVideos,
  related,
  matches,
} from "./src/library.js";

const { authors, videos } = catalog(
  [
    { id: 5, author: 1, title: "夜景", tags: '["旅行/城市"]', views: 3 },
    { id: 4, author: 2, title: "日落", tags: "[]", views: 10 },
    { id: 3, author: 1, title: "海边", tags: "[]", views: 1 },
  ],
  [
    {
      id: 1,
      username: "sky",
      name: "阿天",
      avatar: 1,
      cover: 1,
      description: "Vlog",
    },
    { id: 2, username: "sun", name: "阿阳" },
    { id: 3, username: "new", name: "新人" },
  ],
);
const ids = (rows) => rows.map((v) => v.id);
test("channel routes are case-insensitive and preserve profiles without videos", () => {
  const route = parseRoute("#@SKY");
  assert.deepEqual(route, { page: "channel", value: "sky" });
  const author = authors.find((a) => a.username === route.value);
  assert.equal(videos[0].channel, author);
  assert.deepEqual(
    ids(selectVideos(videos, {}, { page: "channel", value: author.id })),
    [5, 3],
  );
  assert.equal(authors[2].name, "新人");
  assert.deepEqual(selectVideos(videos, {}, { page: "channel", value: 3 }), []);
});
test("search includes usernames, names and tags; tag routes accept escaped slashes", () => {
  assert.ok(matches(authors[0], "阿天"));
  assert.deepEqual(
    ids(selectVideos(videos, {}, parseRoute("#search/@SKY"))),
    [5, 3],
  );
  assert.deepEqual(
    ids(
      selectVideos(
        videos,
        {},
        parseRoute("#tag/" + encodeURIComponent("旅行/城市")),
      ),
    ),
    [5],
  );
  assert.equal(parseRoute("#search/%").page, "missing");
});
test("viewer cannot navigate to admin", () => {
  assert.equal(parseRoute("#admin/videos", false).page, "home");
  assert.equal(parseRoute("#admin/videos", true).page, "admin");
});
test("old browser lists remain usable and ignore removed videos", () => {
  const lists = readLists('{"saved":[3,999,5],"history":[3,5],"liked":null}');
  assert.deepEqual(
    ids(selectVideos(videos, lists, parseRoute("#saved"))),
    [3, 5],
  );
  assert.deepEqual(toggle(lists, "history", 5).history, [5, 3]);
  assert.deepEqual(toggle(lists, "saved", 3).saved, [999, 5]);
  assert.deepEqual(lists.liked, []);
  assert.deepEqual(readLists("{").history, []);
});
test("subscriptions use author IDs, independent of video IDs", () => {
  const lists = toggle(readLists(), "subscriptions", 1);
  assert.deepEqual(
    ids(selectVideos(videos, lists, parseRoute("#subscriptions"))),
    [5, 3],
  );
  assert.deepEqual(toggle(lists, "subscriptions", 1).subscriptions, []);
});
test("related and popular ordering do not mutate the feed", () => {
  assert.deepEqual(ids(related(videos, videos[0])), [3, 4]);
  assert.deepEqual(
    ids(selectVideos(videos, {}, parseRoute("#trending"))),
    [4, 5, 3],
  );
  assert.deepEqual(ids(videos), [5, 4, 3]);
});
