import { lazy, Suspense, useState, useEffect } from "react";
import {
  Bookmark,
  Share2,
  ThumbsUp,
  RectangleHorizontal,
  User,
  ShieldCheck,
} from "lucide-react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
} from "./ui/dialog";
import { Textarea } from "./ui/textarea";
import { api } from "./crypto";
import { Subscribe } from "./Browse";
import { VideoCard, Portrait } from "./Media";
import { ago, related } from "./library";
const Player = lazy(() => import("./Player"));

function Share() {
  const [message, set] = useState("");
  const link = location.href;
  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      set("链接已复制");
    } catch {
      set("请手动复制链接");
    }
  }
  return (
    <Dialog onOpenChange={() => set("")}>
      <DialogTrigger asChild>
        <Button variant="secondary" className="rounded-full">
          <Share2 />
          分享
        </Button>
      </DialogTrigger>
      <DialogContent className="rounded-2xl bg-popover">
        <DialogTitle>分享视频</DialogTitle>
        <DialogDescription>接收者需要登录 Neko 才能观看。</DialogDescription>
        <div className="flex min-w-0 gap-2">
          <Input
            readOnly
            aria-label="视频链接"
            onFocus={(e) => e.target.select()}
            value={link}
          />
          <Button onClick={copy}>复制</Button>
        </div>
        {message && <p role="status">{message}</p>}
      </DialogContent>
    </Dialog>
  );
}

function Comments({ id, notify, admin }) {
  const [comments, set] = useState();
  const [body, write] = useState("");
  const [busy, sending] = useState(false);
  const [failed, fail] = useState(false);
  async function load() {
    fail(false);
    try {
      set(await api("comments", { id }));
    } catch {
      fail(true);
    }
  }
  useEffect(() => {
    load();
  }, [id]);
  async function send(e) {
    e.preventDefault();
    sending(true);
    try {
      await api("comment", { id, body });
      write("");
      await load();
    } catch (err) {
      notify(err);
    } finally {
      sending(false);
    }
  }
  const Icon = admin ? ShieldCheck : User;
  return (
    <section className="mt-6">
      <h2 className="mb-5 text-xl font-bold">{comments?.length} 条评论</h2>
      <form className="flex items-start gap-3" onSubmit={send}>
        <Icon className="size-10 rounded-full bg-secondary p-2" />
        <div className="min-w-0 flex-1">
          <Textarea
            rows={1}
            placeholder="添加评论…"
            aria-label="评论内容"
            maxLength={1000}
            className="min-h-9 rounded-none border-x-0 border-t-0 px-0 focus-visible:ring-0 dark:bg-transparent"
            value={body}
            onChange={(e) => write(e.target.value)}
          />
          {body && (
            <div className="mt-2 flex justify-end gap-2">
              <Button
                disabled={busy}
                type="button"
                variant="ghost"
                className="rounded-full"
                onClick={() => write("")}
              >
                取消
              </Button>
              <Button disabled={busy || !body.trim()} className="rounded-full">
                发布
              </Button>
            </div>
          )}
        </div>
      </form>
      {failed ? (
        <Button variant="link" onClick={load}>
          评论加载失败，重试
        </Button>
      ) : (
        comments?.length === 0 && (
          <p className="my-6 text-center text-sm text-muted-foreground">
            还没有评论，来说点什么吧
          </p>
        )
      )}
      {comments?.map((c, i) => {
        const Role = c.admin ? ShieldCheck : User;
        return (
          <div key={i} className="my-5 flex gap-3">
            <Role
              className={
                "size-10 shrink-0 rounded-full p-2 " +
                (c.admin ? "bg-red-900" : "bg-sky-900")
              }
            />
            <div className="min-w-0 text-sm">
              <b>{c.admin ? "管理员" : "观众"}</b>{" "}
              <span className="text-xs text-muted-foreground">
                {ago(c.created)}
              </span>
              <p className="mt-1 whitespace-pre-wrap">{c.body}</p>
            </div>
          </div>
        );
      })}
    </section>
  );
}

export default function Watch({
  video: v,
  videos,
  admin,
  lists,
  update,
  refresh,
  notify,
}) {
  const collapsible =
    v.description.length > 36 || v.description.split("\n").length > 3;
  const [expanded, expand] = useState(false);
  const [wide, widen] = useState(false);
  const suggestions = related(videos, v);
  function watch() {
    update("history", v.id);
    api("view", { id: v.id }).then(refresh).catch(notify);
  }
  return (
    <main className={"watch " + (wide ? "theater" : "")}>
      <Suspense fallback={<div className="screen" />}>
        <Player url={v.url} onWatch={watch} />
      </Suspense>
      <article className="min-w-0">
        <h1 className="mb-3 text-xl font-bold">{v.title}</h1>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <a
              className="flex min-w-0 items-center gap-3"
              href={"#@" + v.channel.username}
            >
              <Portrait author={v.channel} className="size-10" />
              <div className="min-w-0">
                <h2 className="truncate font-bold">{v.name}</h2>
                <p className="truncate text-xs text-muted-foreground">
                  @{v.channel.username}
                </p>
              </div>
            </a>
            <Subscribe author={v.channel} {...{ lists, update }} />
          </div>
          <div className="flex flex-wrap gap-2">
            {[
              ["liked", "喜欢", ThumbsUp],
              ["saved", "收藏", Bookmark],
            ].map(([key, label, Icon]) => {
              const active = lists[key].includes(v.id);
              return (
                <Button
                  key={key}
                  variant="secondary"
                  className="rounded-full"
                  aria-pressed={active}
                  onClick={() => update(key, v.id)}
                >
                  <Icon fill={active ? "currentColor" : "none"} />
                  {active ? "已" : ""}
                  {label}
                </Button>
              );
            })}
            <Share />
            <Button
              variant="secondary"
              size="icon"
              className="hidden rounded-full lg:inline-flex"
              aria-label="剧场模式"
              title="剧场模式"
              aria-pressed={wide}
              onClick={() => widen(!wide)}
            >
              <RectangleHorizontal />
            </Button>
          </div>
        </div>
        <section className="mt-4 rounded-xl bg-secondary p-3 text-sm">
          <b>
            {v.views.toLocaleString("zh-CN")} 次观看 ·{" "}
            {new Date(v.created * 1000).toLocaleDateString("zh-CN")}
          </b>
          {v.tags.map((t) => (
            <a
              className="ml-2 text-sky-300"
              key={t}
              href={"#tag/" + encodeURIComponent(t)}
            >
              #{t}
            </a>
          ))}
          <p
            className={
              "mt-1 whitespace-pre-wrap " +
              (collapsible && !expanded ? "line-clamp-3" : "")
            }
          >
            {v.description}
          </p>
          {collapsible && (
            <button
              className="mt-1 font-bold"
              aria-expanded={expanded}
              onClick={() => expand(!expanded)}
            >
              {expanded ? "收起" : "展开"}
            </button>
          )}
        </section>
        <Comments id={v.id} {...{ notify, admin }} />
      </article>
      {suggestions.length > 0 && (
        <aside className="min-w-0">
          <h2 className="mb-4 text-lg font-semibold">相关推荐</h2>
          {suggestions.map((video) => (
            <VideoCard key={video.id} video={video} compact />
          ))}
        </aside>
      )}
    </main>
  );
}
