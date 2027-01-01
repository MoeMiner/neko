import { useState, useEffect } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Plus, Pencil, Trash2, X, BarChart3, Video, Users } from "lucide-react";
import { Button } from "./ui/button";
import { api } from "./crypto";

function Stats({ videos }) {
  const [events, set] = useState([]);
  const [error, fail] = useState("");
  const [offset, change] = useState(0);
  const [video, select] = useState(0);
  useEffect(() => {
    api("stats")
      .then(set)
      .catch((e) => fail(e.message));
  }, []);
  const start = Math.floor(Date.now() / 3600000) - 23 - offset * 24;
  const hours = Array.from({ length: 24 }, (_, i) => ({
    hour: start + i,
    login: 0,
    view: 0,
  }));
  for (const e of events) {
    const slot = hours[e.hour - start];
    if (slot && (e.kind === "login" || !video || video === e.video))
      slot[e.kind] += e.total;
  }
  const max = Math.max(1, ...hours.flatMap((h) => [h.login, h.view]));
  const total = (k) => hours.reduce((a, h) => a + h[k], 0);
  if (error) return <p role="alert">{error}</p>;
  return (
    <section className="stats">
      <div className="row wrap">
        <select
          aria-label="时间段"
          value={offset}
          onChange={(e) => change(+e.target.value)}
        >
          {Array.from({ length: 30 }, (_, i) => (
            <option key={i} value={i}>
              {i ? i + " 天前" : "最近 24 小时"}
            </option>
          ))}
        </select>
        <select
          aria-label="观看范围"
          value={video}
          onChange={(e) => select(+e.target.value)}
        >
          <option value="0">所有视频</option>
          {videos.map((v) => (
            <option value={v.id} key={v.id}>
              {v.title}
            </option>
          ))}
        </select>
      </div>
      <h2>
        全站成功登录 {total("login")} 次 · 视频观看 {total("view")} 次
      </h2>
      {hours.toReversed().map(({ hour, login, view }) => (
        <div className="hour" key={hour}>
          <time>
            {new Date(hour * 3600000).toLocaleString("zh-CN", {
              month: "2-digit",
              day: "2-digit",
              hour: "2-digit",
              minute: "2-digit",
              hour12: false,
            })}
          </time>
          <div>
            <div style={{ width: (100 * login) / max + "%" }} />
            <div style={{ width: (100 * view) / max + "%" }} />
          </div>
          <span>登录 {login}</span>
          <span>观看 {view}</span>
        </div>
      ))}
    </section>
  );
}
async function imageData(file) {
  if (file.size > 8 * 1024 * 1024) throw Error("封面不能超过 8 MB");
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(",")[1]);
    reader.onerror = () => reject(Error("无法读取图片"));
    reader.readAsDataURL(file);
  });
}
function Editor({ item, video, authors, done, close }) {
  const [busy, set] = useState(false);
  const [error, fail] = useState("");
  async function submit(e) {
    e.preventDefault();
    set(true);
    try {
      const data = Object.fromEntries(new FormData(e.currentTarget));
      if (video) {
        const url = new URL(data.url);
        data.url = url.href;
        if (
          location.protocol === "https:" &&
          url.protocol === "http:" &&
          !["localhost", "[::1]"].includes(url.hostname) &&
          !url.hostname.startsWith("127.")
        ) {
          throw Error("请使用 HTTPS 视频地址，以便浏览器正常播放");
        }
        data.author = Number(data.author);
        data.tags = data.tags.split(/[,，]/);
        data.cover = data.cover.size ? await imageData(data.cover) : null;
      }
      await api(video ? "video" : "author", { ...data, id: item.id });
      await done();
      close();
    } catch (e) {
      fail(e.message);
      set(false);
    }
  }
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open && !busy) close();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content className="modal" aria-describedby={undefined}>
          <div className="row">
            <Dialog.Title>
              {item.id ? "编辑" : "新增"}
              {video ? "视频" : "作者"}
            </Dialog.Title>
            <Dialog.Close aria-label="关闭">
              <X />
            </Dialog.Close>
          </div>
          <form onSubmit={submit}>
            {video ? (
              <>
                <label>
                  视频标题
                  <input
                    required
                    name="title"
                    defaultValue={item.title}
                    maxLength={150}
                  />
                </label>
                <label>
                  作者
                  <select name="author" defaultValue={item.author} required>
                    <option value="">请选择已有作者</option>
                    {authors.map((a) => (
                      <option value={a.id} key={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  视频资源 URL
                  <input
                    required
                    type="url"
                    name="url"
                    placeholder="https://cdn.example.com/movie/index.m3u8"
                    defaultValue={item.url}
                  />
                </label>
                <label>
                  视频封面 · JPEG / PNG / WebP，最大 8 MB
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    name="cover"
                    required={!item.id}
                  />
                </label>
                <label>
                  标签
                  <input
                    name="tags"
                    defaultValue={item.tags?.join("，")}
                    placeholder="用逗号分隔多个标签"
                  />
                </label>
                <label>
                  视频描述
                  <textarea
                    name="description"
                    rows="3"
                    defaultValue={item.description}
                  />
                </label>
              </>
            ) : (
              <label>
                作者名称
                <input
                  required
                  name="name"
                  defaultValue={item.name}
                  maxLength={60}
                />
              </label>
            )}
            {error && <p role="alert">{error}</p>}
            <Button disabled={busy}>{busy ? "保存中…" : "保存"}</Button>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export default function Admin({ videos, refresh, Cover }) {
  const [revision, bump] = useState(0);
  const [authors, set] = useState([]);
  const [tab, select] = useState("视频");
  const [item, edit] = useState(null);
  const [error, fail] = useState("");
  const video = tab === "视频";
  async function load() {
    set(await api("authors"));
  }
  useEffect(() => {
    load().catch((e) => fail(e.message));
  }, []);
  async function done() {
    await Promise.all([load(), refresh()]);
    bump((n) => n + 1);
    fail("");
  }
  async function remove(x) {
    if (
      !confirm(
        "确认删除「" +
          (x.title || x.name) +
          "」" +
          (video ? "及其全部评论" : "") +
          "？",
      )
    )
      return;
    try {
      await api(video ? "deleteVideo" : "deleteAuthor", { id: x.id });
      await done();
    } catch {
      fail(video ? "删除失败" : "删除失败，请先移除此作者关联的视频");
    }
  }
  const items = video ? videos : authors;
  return (
    <>
      <h1>管理中心</h1>
      <div className="row wrap">
        <div className="chips">
          {[
            ["视频", Video],
            ["作者", Users],
            ["统计", BarChart3],
          ].map(([name, Icon]) => (
            <Button
              key={name}
              variant="secondary"
              aria-pressed={name === tab}
              onClick={() => {
                select(name);
                fail("");
              }}
            >
              <Icon />
              {name}
            </Button>
          ))}
        </div>
        {tab !== "统计" && (
          <Button onClick={() => edit({})} disabled={video && !authors.length}>
            <Plus />
            新增{tab}
          </Button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      {tab === "统计" ? (
        <Stats videos={videos} />
      ) : (
        <>
          {video && !authors.length ? (
            <Button variant="secondary" onClick={() => select("作者")}>
              请先创建作者
            </Button>
          ) : (
            !items.length && <p>暂无{tab}</p>
          )}
          {items.map((x) => (
            <div key={x.id} className="row entry">
              {video && <Cover key={revision} id={x.id} />}
              <div>
                {video && (
                  <a href={"#watch/" + x.id}>
                    <strong>{x.title}</strong>
                  </a>
                )}
                <p>
                  {x.name} {video && " · " + x.views + " 次观看"}
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                aria-label="编辑"
                onClick={() => edit(x)}
              >
                <Pencil />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label="删除"
                onClick={() => remove(x)}
              >
                <Trash2 />
              </Button>
            </div>
          ))}
          {item && (
            <Editor
              {...{ item, video, authors, done }}
              close={() => edit(null)}
            />
          )}
        </>
      )}
    </>
  );
}
