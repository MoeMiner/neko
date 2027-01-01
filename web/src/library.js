export function parseRoute(hash, admin) {
  const [path, param = ""] = hash.replace(/^#/, "").split("/");
  let value;
  try {
    value = decodeURIComponent(param);
  } catch {
    return { page: "missing" };
  }
  if (path === "admin" && admin) return { page: path, value };
  if (path.startsWith("@"))
    return { page: "channel", value: path.slice(1).toLowerCase() };
  if (path === "watch") return { page: path, value: Number(value) };
  if (
    [
      "home",
      "trending",
      "authors",
      "subscriptions",
      "history",
      "liked",
      "saved",
      "search",
      "tag",
    ].includes(path)
  )
    return { page: path, value };
  return { page: "home" };
}

export function catalog(rows, profiles) {
  const authors = new Map(
    profiles.map((a) => [
      a.id,
      { ...a, username: a.username || "author-" + a.id },
    ]),
  );
  const videos = rows.map((v) => {
    if (!authors.has(v.author))
      authors.set(v.author, {
        id: v.author,
        name: v.name,
        username: v.username || "author-" + v.author,
        avatar: v.avatar,
      });
    return { ...v, tags: JSON.parse(v.tags), channel: authors.get(v.author) };
  });
  return { authors: [...authors.values()], videos };
}

export function readLists(raw) {
  let data;
  try {
    data = JSON.parse(raw);
  } catch {}
  return Object.fromEntries(
    ["history", "saved", "liked", "subscriptions"].map((k) => [
      k,
      Array.isArray(data?.[k]) ? data[k].filter(Number.isSafeInteger) : [],
    ]),
  );
}

export function toggle(lists, key, id) {
  const rest = lists[key].filter((x) => x !== id);
  return {
    ...lists,
    [key]: key !== "history" && lists[key].includes(id) ? rest : [id, ...rest],
  };
}

export function matches(author, query, video) {
  return [
    author.name,
    "@" + author.username,
    video?.title,
    ...(video?.tags ?? []),
  ]
    .join(" ")
    .toLowerCase()
    .includes(query.trim().toLowerCase());
}

export function selectVideos(videos, lists, { page, value }) {
  switch (page) {
    case "channel":
      return videos.filter((v) => v.channel.username.toLowerCase() === value);
    case "subscriptions":
      return videos.filter((v) => lists.subscriptions.includes(v.author));
    case "tag":
      return videos.filter((v) => v.tags.includes(value));
    case "search":
      return videos.filter((v) => matches(v.channel, value, v));
    case "trending":
      return [...videos].sort((a, b) => b.views - a.views);
    case "saved":
    case "history":
    case "liked": {
      const byId = new Map(videos.map((v) => [v.id, v]));
      return lists[page].map((id) => byId.get(id)).filter(Boolean);
    }
    default:
      return videos;
  }
}

export function related(videos, current) {
  const score = (v) =>
    Number(v.author === current.author) +
    v.tags.filter((t) => current.tags.includes(t)).length;
  return videos
    .filter((v) => v.id !== current.id)
    .sort((a, b) => score(b) - score(a));
}

export function ago(seconds) {
  const elapsed = Math.max(0, Date.now() / 1000 - seconds);
  for (const [size, unit] of [
    [31536000, "年"],
    [2592000, "个月"],
    [86400, "天"],
    [3600, "小时"],
    [60, "分钟"],
  ]) {
    if (elapsed >= size) return Math.floor(elapsed / size) + " " + unit + "前";
  }
  return "刚刚";
}
