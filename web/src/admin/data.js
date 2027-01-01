const bytes = (value) => new TextEncoder().encode(value).length;

export function prepare(data, authors, secure) {
  if (bytes(data.description) > 30000) throw Error("描述不能超过 30,000 字节");
  if ("username" in data) {
    const name = data.name.trim();
    const username = data.username.trim();
    if (!name) throw Error("请输入作者名称");
    if (!/^[a-z0-9_-]{1,40}$/i.test(username))
      throw Error("用户名仅支持 1–40 位字母、数字、下划线和短横线，不含 @");
    const others = authors.filter((a) => a.id !== data.id);
    if (others.some((a) => a.name === name)) throw Error("作者名称已存在");
    if (others.some((a) => a.username.toLowerCase() === username.toLowerCase()))
      throw Error("用户名已存在");
    return { ...data, name, username };
  }

  const title = data.title.trim();
  if (!title) throw Error("请输入视频标题");
  const url = new URL(data.url);
  if (!["http:", "https:"].includes(url.protocol))
    throw Error("请使用 HTTP 或 HTTPS 视频地址");
  if (
    secure &&
    url.protocol === "http:" &&
    !["localhost", "[::1]"].includes(url.hostname) &&
    !/^127\.\d+\.\d+\.\d+$/.test(url.hostname)
  )
    throw Error("请使用 HTTPS 视频地址，以便浏览器正常播放");
  const tags = [
    ...new Set(
      data.tags
        .split(/[,，]/)
        .map((t) => t.trim())
        .filter(Boolean),
    ),
  ];
  if (tags.length > 40 || tags.some((t) => bytes(t) > 120))
    throw Error("最多 40 个标签，每个不能超过 120 字节");
  return { ...data, title, url: url.href, author: Number(data.author), tags };
}

export async function imageData(file) {
  if (!file) return file;
  if (file.size > 8 * 1024 * 1024) throw Error("每张图片不能超过 8 MiB");
  if (
    !file.size ||
    !["image/jpeg", "image/png", "image/webp"].includes(file.type)
  )
    throw Error("请选择有效的 JPEG、PNG 或 WebP 图片");
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(",")[1]);
    reader.onerror = () => reject(Error("无法读取图片"));
    reader.readAsDataURL(file);
  });
}

export function hourly(events, start, video) {
  const hours = Array.from({ length: 24 }, (_, i) => ({
    hour: start + i,
    login: 0,
    view: 0,
  }));
  for (const event of events) {
    const slot = hours[event.hour - start];
    if (!slot) continue;
    if (event.kind === "login") slot.login += event.total;
    if (event.kind === "view" && (!video || event.video === video))
      slot.view += event.total;
  }
  return hours;
}
