import { test } from "node:test";
import assert from "node:assert/strict";
import { prepare, imageData, hourly } from "./data.js";

const author = { id: 1, name: "小猫", username: "cat", description: "简介" };
test("editing preserves the author's own username; duplicates and invalid fields are rejected", () => {
  assert.deepEqual(prepare(author, [author]), author);
  assert.throws(
    () =>
      prepare({ ...author, id: 2, name: "其他", username: "CAT" }, [author]),
    /用户名已存在/,
  );
  assert.throws(() => prepare({ ...author, username: "@cat" }, []), /用户名/);
  assert.throws(
    () => prepare({ ...author, description: "猫".repeat(10001) }, []),
    /描述/,
  );
});

test("unchanged and removed images stay distinct, and oversized files are rejected", async () => {
  assert.equal(await imageData(undefined), undefined);
  assert.equal(await imageData(""), "");
  await assert.rejects(imageData({ size: 8 * 1024 * 1024 + 1 }), /8 MiB/);
});

test("video form normalizes tags and author, rejecting mixed content", () => {
  const data = {
    title: " 小猫 ",
    tags: "猫， 猫, 视频,",
    author: "2",
    description: "",
    url: "https://example.com/index.m3u8",
  };
  assert.deepEqual(prepare(data, [], true), {
    ...data,
    title: "小猫",
    tags: ["猫", "视频"],
    author: 2,
  });
  assert.throws(
    () => prepare({ ...data, url: "http://example.com" }, [], true),
    /HTTPS/,
  );
});

test("24 hour window filters views but not logins", () => {
  const hours = hourly(
    [
      { hour: 1, kind: "login", total: 2 },
      { hour: 1, kind: "view", video: 1, total: 3 },
      { hour: 1, kind: "view", video: 2, total: 5 },
      { hour: 25, kind: "login", total: 7 },
    ],
    1,
    2,
  );
  assert.equal(hours.length, 24);
  assert.deepEqual(hours[0], { hour: 1, login: 2, view: 5 });
  assert.deepEqual(hours.at(-1), { hour: 24, login: 0, view: 0 });
});
