import { useState } from "react";
import {
  Plus,
  Pencil,
  Trash2,
  ChartNoAxesCombined,
  Video,
  Users,
  Search,
  Eye,
  X,
} from "lucide-react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Avatar, AvatarFallback } from "./ui/avatar";
import Editor from "./admin/Editor";
import Stats from "./admin/Stats";

const pages = [
  ["#admin", "视频", Video],
  ["#admin/authors", "作者", Users],
  ["#admin/stats", "数据分析", ChartNoAxesCombined],
];
export default function Admin({ videos, authors, refresh, Cover }) {
  const [route, label] =
    pages.find(([path]) => path === location.hash) ?? pages[0];
  const views = videos.reduce((sum, v) => sum + v.views, 0);
  return (
    <section className="mx-auto max-w-6xl space-y-6 py-4">
      <h1 className="text-2xl font-bold">管理中心</h1>
      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        {[
          [Video, "视频", videos.length, "text-rose-400"],
          [Users, "作者", authors.length, "text-violet-400"],
          [Eye, "累计观看", views, "text-cyan-400"],
        ].map(([Icon, title, value, color]) => (
          <div key={title} className="rounded-2xl border bg-card p-3 sm:p-5">
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground sm:text-sm">
              <Icon size={16} className={color} />
              {title}
            </p>
            <p className="mt-2 text-xl font-semibold tabular-nums wrap-anywhere sm:text-3xl">
              {value.toLocaleString()}
            </p>
          </div>
        ))}
      </div>
      <nav aria-label="管理中心" className="flex gap-2 border-b">
        {pages.map(([path, title, Icon]) => (
          <a
            href={path}
            key={path}
            aria-current={path === route ? "page" : undefined}
            className="flex items-center gap-1.5 border-b-2 border-transparent px-2 pb-3 text-sm font-semibold text-muted-foreground hover:text-foreground aria-[current=page]:border-primary aria-[current=page]:text-foreground sm:px-5"
          >
            <Icon size={17} />
            {title}
          </a>
        ))}
      </nav>
      {route === "#admin/stats" ? (
        <Stats videos={videos} />
      ) : (
        <Library
          key={route}
          video={route === "#admin"}
          {...{ videos, authors, refresh, Cover, label }}
        />
      )}
    </section>
  );
}

function Library({ videos, authors, refresh, Cover, video, label }) {
  const [revision, bump] = useState(0);
  const [dialog, edit] = useState(null);
  const [query, search] = useState("");
  const [message, setMessage] = useState("");
  const [error, fail] = useState("");
  const term = query.trim().toLowerCase();
  const counts = new Map();
  for (const v of videos) counts.set(v.author, (counts.get(v.author) || 0) + 1);
  const items = (video ? videos : authors).filter((x) =>
    [x.title, x.name, "@" + x.username, ...(x.tags ?? [])]
      .join(" ")
      .toLowerCase()
      .includes(term),
  );
  async function done(text) {
    setMessage(text);
    fail("");
    try {
      await refresh();
      bump((n) => n + 1);
    } catch {
      fail("列表刷新失败，请重新加载页面。");
    } finally {
      edit(null);
    }
  }
  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <div className="relative min-w-0 sm:w-80">
          <Search
            size={16}
            className="absolute top-2.5 left-3 text-muted-foreground"
          />
          <Input
            className="rounded-full pl-9"
            type="search"
            aria-label={"搜索" + label}
            placeholder={
              video ? "搜索视频、作者或标签" : "搜索作者名称或用户名"
            }
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </div>
        {video && !authors.length ? (
          <Button asChild className="rounded-full">
            <a href="#admin/authors">先创建作者</a>
          </Button>
        ) : (
          <Button className="rounded-full" onClick={() => edit({ item: {} })}>
            <Plus />
            新增{label}
          </Button>
        )}
      </div>
      {message && (
        <div
          role="status"
          className="flex items-center justify-between rounded-xl bg-muted px-4 py-1 text-sm"
        >
          {message}
          <Button
            size="icon"
            variant="ghost"
            aria-label="关闭提示"
            onClick={() => setMessage("")}
          >
            <X />
          </Button>
        </div>
      )}
      {error && (
        <p role="alert" className="text-red-400">
          {error}
        </p>
      )}
      <div className="divide-y rounded-2xl border bg-card text-sm">
        {!items.length && (
          <p className="py-16 text-center text-muted-foreground">
            {query ? "没有匹配的结果" : "暂无" + label}
          </p>
        )}
        {items.map((x) => {
          const title = video ? x.title : x.name;
          const count = counts.get(x.id) || 0;
          return (
            <div
              key={x.id}
              className="flex items-center gap-1 px-2 py-4 sm:gap-3 sm:px-5"
            >
              <a
                href={video ? "#watch/" + x.id : "#@" + x.username}
                className="flex min-w-0 flex-1 items-center gap-2 hover:underline sm:gap-4"
              >
                {video ? (
                  <div className="aspect-video w-16 shrink-0 overflow-hidden rounded-lg bg-muted sm:w-28 [&_img]:size-full [&_img]:object-cover">
                    <Cover id={x.id} key={revision} />
                  </div>
                ) : (
                  <Avatar size="lg">
                    {x.avatar ? (
                      <Cover key={revision} id={x.id} kind="avatar" />
                    ) : (
                      <AvatarFallback>{Array.from(x.name)[0]}</AvatarFallback>
                    )}
                  </Avatar>
                )}
                <div className="min-w-0">
                  <h2 className="truncate font-semibold">{title}</h2>
                  <p className="mt-1 truncate text-xs text-muted-foreground">
                    {video ? x.name : "@" + x.username}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground sm:hidden">
                    {video ? x.views + " 次观看" : count + " 部视频"}
                  </p>
                </div>
              </a>
              <span className="hidden text-muted-foreground tabular-nums sm:block">
                {video
                  ? x.views.toLocaleString() + " 次观看"
                  : count + " 部视频"}
              </span>
              <Button
                variant="ghost"
                size="icon"
                aria-label={"编辑" + title}
                onClick={() => edit({ item: x })}
              >
                <Pencil />
              </Button>
              <Button
                variant="ghost"
                className="text-muted-foreground hover:text-red-400"
                size="icon"
                aria-label={"删除" + title}
                onClick={() => {
                  if (!video && count) {
                    setMessage("");
                    fail("请先移除或转移该作者关联的 " + count + " 部视频。");
                  } else edit({ item: x, deleting: true });
                }}
              >
                <Trash2 />
              </Button>
            </div>
          );
        })}
      </div>
      {dialog && (
        <Editor
          {...dialog}
          {...{ video, authors, Cover, done }}
          close={() => edit(null)}
        />
      )}
    </>
  );
}
