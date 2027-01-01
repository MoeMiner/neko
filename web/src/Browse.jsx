import { useState } from "react";
import { Bell, ChevronRight, Clapperboard, SearchX, Users } from "lucide-react";
import { Button } from "./ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "./ui/dialog";
import { Portrait, VideoCard, Cover } from "./Media";
import { matches, selectVideos } from "./library";

export function Subscribe({ author, lists, update }) {
  const active = lists.subscriptions.includes(author.id);
  return (
    <Button
      variant="secondary"
      className={
        active
          ? "rounded-full"
          : "rounded-full bg-white text-black hover:bg-zinc-200"
      }
      title="订阅保存在当前浏览器"
      aria-pressed={active}
      onClick={() => update("subscriptions", author.id)}
    >
      {active && <Bell />}
      {active ? "已订阅" : "订阅"}
    </Button>
  );
}

function Channel({ author, count, lists, update }) {
  return (
    <>
      {author.cover ? (
        <Cover id={author.id} kind="banner" className="channel-banner" />
      ) : (
        <div className="channel-banner bg-[url(/dusk.webp)] bg-cover bg-center" />
      )}
      <div className="my-6 flex items-start gap-4 md:gap-6">
        <Portrait
          author={author}
          className="size-20 text-3xl md:size-36 md:text-5xl"
        />
        <div className="min-w-0 space-y-2">
          <h1 className="text-2xl font-bold md:text-4xl">{author.name}</h1>
          <p className="text-sm">
            @{author.username}{" "}
            <span className="text-muted-foreground"> · {count} 个视频</span>
          </p>
          {author.description && (
            <Dialog>
              <DialogTrigger className="flex max-w-full items-center gap-1 text-sm text-muted-foreground hover:text-white">
                <span className="truncate">{author.description}</span>
                <ChevronRight className="size-4 shrink-0" />
              </DialogTrigger>
              <DialogContent className="max-h-[80dvh] overflow-auto wrap-anywhere rounded-2xl bg-popover">
                <DialogTitle className="pr-6">{author.name}</DialogTitle>
                <DialogDescription className="whitespace-pre-wrap leading-relaxed">
                  {author.description}
                </DialogDescription>
              </DialogContent>
            </Dialog>
          )}
          <Subscribe {...{ author, lists, update }} />
        </div>
      </div>
    </>
  );
}

function Channels({ authors, lists, update }) {
  return (
    <div className="mb-6 grid gap-4 xl:grid-cols-2">
      {authors.map((author) => (
        <div
          key={author.id}
          className="flex min-w-0 items-center justify-between gap-2 border-b py-4"
        >
          <a
            href={"#@" + author.username}
            className="flex min-w-0 items-center gap-3"
          >
            <Portrait author={author} className="size-14 text-xl sm:size-20" />
            <div className="min-w-0">
              <h2 className="truncate text-lg font-bold">{author.name}</h2>
              <p className="truncate text-sm text-muted-foreground">
                @{author.username}
              </p>
              <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
                {author.description}
              </p>
            </div>
          </a>
          <Subscribe {...{ author, lists, update }} />
        </div>
      ))}
    </div>
  );
}

export function Empty({ title, children, icon: Icon = Clapperboard }) {
  return (
    <section className="flex flex-col items-center gap-4 py-20 text-center">
      <Icon className="size-14 text-muted-foreground" strokeWidth={1.3} />
      <h2 className="text-xl font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function Tags({ videos, selected }) {
  const tags = [...new Set(videos.flatMap((v) => v.tags))];
  return (
    <div className="tags">
      {[null, ...tags].map((tag) => (
        <Button
          key={tag ?? ""}
          asChild
          variant="secondary"
          size="sm"
          className="rounded-lg px-3 aria-current:bg-white aria-current:text-black"
        >
          <a
            href={tag ? "#tag/" + encodeURIComponent(tag) : "#home"}
            aria-current={tag === selected ? "page" : undefined}
          >
            {tag ?? "全部"}
          </a>
        </Button>
      ))}
    </div>
  );
}

export function Browse({
  route,
  title,
  videos,
  authors,
  admin,
  lists,
  update,
}) {
  const { page, value } = route;
  const [sort, setSort] = useState("最新");
  const isHome = page === "home" || page === "tag",
    search = page === "search",
    directory = page === "authors";
  const author =
    page === "channel" &&
    authors.find((a) => a.username.toLowerCase() === value);
  const channels = directory
    ? authors
    : search
      ? authors.filter((a) => matches(a, value))
      : [];
  const rows = selectVideos(
    videos,
    lists,
    author ? { page, value: author.id } : route,
  );
  if ((page === "channel" && !author) || page === "missing" || page === "watch")
    return (
      <Empty title="找不到这个页面">
        <Button asChild>
          <a href="#home">返回首页</a>
        </Button>
      </Empty>
    );
  if (author && sort === "最热门") rows.sort((a, b) => b.views - a.views);
  if (author && sort === "最早") rows.reverse();
  return (
    <div className={author ? "mx-auto max-w-[1320px]" : ""}>
      {isHome ? (
        <Tags videos={videos} selected={page === "tag" ? value : null} />
      ) : author ? (
        <>
          <Channel {...{ author, lists, update }} count={rows.length} />
          <div className="mb-4 border-b">
            <h2 className="inline-block border-b-2 border-white pb-3 font-semibold">
              视频
            </h2>
          </div>
          <div className="mb-5 flex gap-2">
            {["最新", "最热门", "最早"].map((label) => (
              <Button
                key={label}
                size="sm"
                variant="secondary"
                aria-pressed={label === sort}
                onClick={() => setSort(label)}
                className="rounded-lg aria-pressed:bg-white aria-pressed:text-black"
              >
                {label}
              </Button>
            ))}
          </div>
        </>
      ) : (
        <h1 className="mb-5 text-2xl font-bold">
          {search ? "“" + value + "” 的搜索结果" : title}
        </h1>
      )}
      {channels.length > 0 && (
        <Channels authors={channels} {...{ lists, update }} />
      )}
      {!directory && (
        <div className="gallery">
          {rows.map((video) => (
            <VideoCard key={video.id} video={video} hideAuthor={!!author} />
          ))}
        </div>
      )}
      {directory && !channels.length ? (
        <Empty icon={Users} title="还没有作者" />
      ) : (
        !directory &&
        !rows.length &&
        !channels.length && (
          <Empty
            icon={search ? SearchX : Clapperboard}
            title={
              search || page === "tag"
                ? "没有找到匹配的视频"
                : page === "subscriptions"
                  ? "暂时没有订阅动态"
                  : "这里还没有视频"
            }
          >
            {admin && isHome && !videos.length ? (
              <Button asChild>
                <a href="#admin">前往管理中心</a>
              </Button>
            ) : (
              page !== "home" && (
                <Button asChild variant="secondary">
                  <a href={page === "subscriptions" ? "#authors" : "#home"}>
                    {page === "subscriptions" ? "发现作者" : "返回首页"}
                  </a>
                </Button>
              )
            )}
          </Empty>
        )
      )}
    </div>
  );
}
