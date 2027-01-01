import React, { Suspense, lazy, useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowRight,
  Eye,
  EyeOff,
  LockKeyhole,
  ShieldCheck,
  LoaderCircle,
  Search,
  House,
  History,
  Bookmark,
  ThumbsUp,
  LogOut,
  Settings2,
  Clapperboard,
  Play,
  MessageCircle,
  ChevronLeft,
} from "lucide-react";
import { Button } from "./ui/button";
import { api, login, restore, logout } from "./crypto";
import Admin from "./Admin";
import "./style.css";

const Player = lazy(() => import("./Player"));
function Brand() {
  return (
    <a href="#home" className="brand" aria-label="Neko 首页">
      <span>
        <Play size={20} fill="white" />
      </span>
      Neko
    </a>
  );
}
function Gate({ enter }) {
  const [show, reveal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState("");
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    fail("");
    try {
      enter(await login(e.currentTarget.password.value));
    } catch (err) {
      fail(err.message);
      setBusy(false);
    }
  }
  return (
    <main className="gate">
      <section className="art">
        <Brand />
      </section>
      <section className="access">
        <form onSubmit={submit}>
          <h1>欢迎回来</h1>
          <p>输入访问密码，进入 Neko 私人影院</p>
          <label htmlFor="password">访问密码</label>
          <div className="password">
            <LockKeyhole size={19} />
            <input
              id="password"
              name="password"
              type={show ? "text" : "password"}
              autoComplete="current-password"
              required
              placeholder="请输入密码"
              maxLength={512}
            />
            <button
              aria-label={show ? "隐藏密码" : "显示密码"}
              type="button"
              onClick={() => reveal(!show)}
            >
              {show ? <EyeOff size={20} /> : <Eye size={20} />}
            </button>
          </div>
          {error && <p role="alert">{error}</p>}
          <Button disabled={busy}>
            {busy ? (
              <>
                <LoaderCircle className="animate-spin" />
                正在验证
              </>
            ) : (
              <>
                进入影院
                <ArrowRight />
              </>
            )}
          </Button>
          <small>
            <ShieldCheck size={16} />
            登录时自动完成安全验证
          </small>
        </form>
      </section>
    </main>
  );
}
export function Cover({ id }) {
  const ref = useRef(null);
  const [src, set] = useState("");
  useEffect(() => {
    let active = true;
    let url;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        api("cover", { id })
          .then((data) => {
            if (active) {
              url = URL.createObjectURL(data);
              set(url);
            }
          })
          .catch(() => {});
      },
      { rootMargin: "180px" },
    );
    observer.observe(ref.current);
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
      observer.disconnect();
    };
  }, [id]);
  return (
    <div className="cover" ref={ref}>
      {src && <img alt="" src={src} />}
    </div>
  );
}
const pages = {
  home: ["首页", House],
  saved: ["我的收藏", Bookmark],
  liked: ["喜欢的视频", ThumbsUp],
  history: ["观看历史", History],
  admin: ["管理中心", Settings2],
};
const date = (seconds) => new Date(seconds * 1000).toLocaleDateString("zh-CN");
function Card({ v }) {
  return (
    <a className="card" href={"#watch/" + v.id}>
      <Cover id={v.id} />
      <div>
        <strong>{v.title}</strong>
        <p>{v.name}</p>
        <p>
          {v.views} 次观看 · {date(v.created)}
        </p>
      </div>
    </a>
  );
}
function Watch({ v, videos, lists, update, refresh, notify }) {
  const [comments, set] = useState([]);
  const [body, write] = useState("");
  const [busy, sending] = useState(false);
  const id = v.id;
  async function load() {
    set(await api("comments", { id }));
  }
  useEffect(() => {
    load().catch(notify);
    window.scrollTo(0, 0);
  }, [id]);
  async function send(e) {
    e.preventDefault();
    sending(true);
    try {
      await api("comment", { id, body });
      write("");
      await load();
    } catch (e) {
      notify(e);
    } finally {
      sending(false);
    }
  }
  return (
    <div className="watch">
      <article>
        <Button variant="ghost" onClick={() => (location.hash = "home")}>
          <ChevronLeft />
          返回首页
        </Button>
        <Suspense fallback={<div className="screen" />}>
          <Player
            url={v.url}
            onWatch={() => {
              update("history", id);
              api("view", { id }).then(refresh).catch(notify);
            }}
          />
        </Suspense>
        <h1>{v.title}</h1>
        <div className="row wrap">
          <strong>{v.name}</strong>
          <div className="row">
            {["liked", "saved"].map((k) => {
              const Icon = pages[k][1];
              const active = lists[k].includes(id);
              return (
                <Button
                  key={k}
                  variant="secondary"
                  aria-pressed={active}
                  onClick={() => update(k, id)}
                >
                  <Icon fill={active ? "currentColor" : "none"} />
                  {active ? "已" : ""}
                  {k === "liked" ? "喜欢" : "收藏"}
                </Button>
              );
            })}
          </div>
        </div>
        <section className="desc">
          <b>
            {v.views} 次观看 · {date(v.created)}
          </b>{" "}
          {v.tags.map((t) => (
            <span key={t}> #{t}</span>
          ))}
          <p>{v.description}</p>
        </section>
        <h2>
          <MessageCircle size={21} />
          评论 {comments.length}
        </h2>
        <form onSubmit={send} className="row">
          <input
            placeholder="写下评论…"
            aria-label="评论内容"
            value={body}
            maxLength={1000}
            onChange={(e) => write(e.target.value)}
          />
          <Button disabled={busy || !body.trim()}>发布</Button>
        </form>
        {comments.map((c, i) => (
          <div className="comment" key={i}>
            <b>{c.admin ? "管理员" : "观众"}</b>{" "}
            <small>{new Date(c.created * 1000).toLocaleString("zh-CN")}</small>
            <p>{c.body}</p>
          </div>
        ))}
      </article>
      <aside>
        <h2>更多视频</h2>
        {videos
          .filter((x) => x.id !== id)
          .map((x) => (
            <Card key={x.id} v={x} />
          ))}
      </aside>
    </div>
  );
}
function Library({ admin }) {
  const [videos, set] = useState([]);
  const [loaded, ready] = useState(false);
  const [route, go] = useState(location.hash.slice(1));
  const [tag, select] = useState(null);
  const [search, find] = useState("");
  const [error, fail] = useState("");
  const notify = (e) => fail(e.message);
  const [lists, store] = useState(() => {
    try {
      return (
        JSON.parse(localStorage.getItem("neko")) || {
          saved: [],
          liked: [],
          history: [],
        }
      );
    } catch {
      return { saved: [], liked: [], history: [] };
    }
  });
  function update(k, id) {
    const rest = lists[k].filter((x) => x !== id);
    const next = {
      ...lists,
      [k]: k !== "history" && lists[k].includes(id) ? rest : [id, ...rest],
    };
    store(next);
    try {
      localStorage.setItem("neko", JSON.stringify(next));
    } catch {
      fail("浏览器禁止本地存储");
    }
  }
  async function refresh() {
    const rows = await api("videos");
    set(rows.map((v) => ({ ...v, tags: JSON.parse(v.tags) })));
    ready(true);
  }
  useEffect(() => {
    refresh().catch(notify);
    const change = () => {
      go(location.hash.slice(1));
      select(null);
      find("");
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);
  const [path, id] = route.split("/");
  const page =
    Object.hasOwn(pages, path) && (path !== "admin" || admin) ? path : "home";
  const current = path === "watch" && videos.find((v) => v.id === Number(id));
  const management = page === "admin";
  const list = lists[page]
    ? lists[page].map((id) => videos.find((v) => v.id === id)).filter(Boolean)
    : videos;
  const results = list.filter(
    (v) =>
      (!tag || v.tags.includes(tag)) &&
      [v.title, v.name, ...v.tags]
        .join(" ")
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  return (
    <>
      <header>
        <Brand />
        {!management && !current && (
          <div className="search">
            <Search size={19} />
            <input
              type="search"
              aria-label="搜索视频"
              placeholder="搜索视频、作者或标签"
              value={search}
              onChange={(e) => find(e.target.value)}
            />
          </div>
        )}
        <Button
          variant="ghost"
          size="icon"
          aria-label="退出登录"
          title="退出登录"
          onClick={() => logout().catch(notify)}
        >
          <LogOut />
        </Button>
      </header>
      {error && (
        <button className="toast" onClick={() => fail("")}>
          {error} ×
        </button>
      )}
      {!current && (
        <nav>
          {Object.entries(pages).map(
            ([key, [name, Icon]]) =>
              (key !== "admin" || admin) && (
                <a
                  key={key}
                  className={page === key ? "active" : ""}
                  href={"#" + key}
                >
                  <Icon size={21} />
                  {name}
                </a>
              ),
          )}
        </nav>
      )}
      {!loaded ? (
        <p className="empty">加载中…</p>
      ) : current ? (
        <Watch
          key={current.id}
          v={current}
          {...{ videos, lists, update, refresh, notify }}
        />
      ) : (
        <main className="library">
          {management ? (
            <Admin {...{ videos, refresh, Cover }} />
          ) : (
            <>
              {page === "home" ? (
                <div className="chips">
                  {[null, ...new Set(videos.flatMap((v) => v.tags))].map(
                    (t) => (
                      <Button
                        key={t ?? ""}
                        variant="secondary"
                        aria-pressed={tag === t}
                        onClick={() => select(t)}
                      >
                        {t ?? "全部"}
                      </Button>
                    ),
                  )}
                </div>
              ) : (
                <h1>{pages[page][0]}</h1>
              )}
              <div className="gallery">
                {results.map((v) => (
                  <Card v={v} key={v.id} />
                ))}
              </div>
              {!results.length && (
                <div className="empty">
                  <Clapperboard size={48} />
                  <h2>
                    {search || tag ? "没有找到匹配的视频" : "这里还没有视频"}
                  </h2>
                  {admin && page === "home" && !videos.length && (
                    <Button asChild>
                      <a href="#admin">前往管理中心</a>
                    </Button>
                  )}
                </div>
              )}
            </>
          )}
        </main>
      )}
    </>
  );
}
function App() {
  const [user, enter] = useState();
  useEffect(() => {
    restore()
      .then(enter)
      .catch(() => enter(null));
  }, []);
  if (user === undefined) return null;
  return user ? <Library admin={user.admin} /> : <Gate enter={enter} />;
}
createRoot(document.getElementById("root")).render(<App />);
