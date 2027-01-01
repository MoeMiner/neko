import { useState } from "react";
import {
  Menu,
  ArrowLeft,
  Search,
  House,
  Flame,
  Users,
  History,
  Bookmark,
  ThumbsUp,
  LogOut,
  Settings2,
  PanelsTopLeft,
  UserRound,
  ShieldCheck,
} from "lucide-react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "./ui/dialog";
import { Portrait } from "./Media";
import { logout } from "./crypto";

export const pages = {
  home: ["首页", House],
  trending: ["热门", Flame],
  subscriptions: ["订阅", PanelsTopLeft],
  authors: ["作者", Users],
  history: ["观看历史", History],
  saved: ["我的收藏", Bookmark],
  liked: ["喜欢的视频", ThumbsUp],
  admin: ["管理中心", Settings2],
};

export function Brand() {
  return (
    <a
      href="#home"
      className="flex shrink-0 items-center gap-1.5 text-2xl font-extrabold tracking-tight text-white"
      aria-label="Neko 首页"
    >
      <img src="/neko.svg" alt="" width="34" height="34" />
      Neko
    </a>
  );
}

function SearchBar({ query }) {
  const [show, set] = useState(false);
  function submit(e) {
    e.preventDefault();
    const term = e.currentTarget.elements.query.value.trim();
    location.hash = term ? "search/" + encodeURIComponent(term) : "home";
    set(false);
  }
  return (
    <>
      <Button
        variant="ghost"
        className="ml-auto rounded-full sm:hidden"
        size="icon-lg"
        aria-label="搜索"
        onClick={() => set(true)}
      >
        <Search className="size-5" />
      </Button>
      <form
        className={show ? "search mobile-search" : "search"}
        onSubmit={submit}
        role="search"
      >
        {show && (
          <Button
            variant="ghost"
            className="mr-2 rounded-full sm:hidden"
            type="button"
            size="icon-lg"
            aria-label="关闭搜索"
            onClick={() => set(false)}
          >
            <ArrowLeft />
          </Button>
        )}
        <Input
          key={String(show)}
          type="search"
          autoFocus={show}
          name="query"
          defaultValue={query}
          placeholder="搜索视频、作者或标签"
          aria-label="搜索视频、作者或标签"
          onKeyDown={(e) => {
            if (e.key === "Escape") set(false);
          }}
          className="h-10 rounded-l-full rounded-r-none pl-5 md:text-base dark:bg-transparent"
        />
        <Button
          aria-label="提交搜索"
          variant="secondary"
          className="h-10 rounded-l-none rounded-r-full border border-l-0 border-input px-6"
        >
          <Search className="size-5" />
        </Button>
      </form>
    </>
  );
}

export default function Shell({
  route,
  admin,
  authors,
  lists,
  notify,
  children,
}) {
  const [collapsed, toggle] = useState(false);
  const [drawer, open] = useState(false);
  const [account, showAccount] = useState(false);
  const watch = route.page === "watch",
    manage = route.page === "admin";
  const Role = admin ? ShieldCheck : UserRound;
  const subscriptions = authors.filter((a) =>
    lists.subscriptions.includes(a.id),
  );
  function link(key) {
    const [label, Icon] = pages[key];
    const active =
      key === route.page || (key === "home" && route.page === "tag");
    return (
      <a
        key={key}
        href={"#" + key}
        aria-current={active ? "page" : undefined}
        title={label}
        onClick={() => {
          open(false);
          showAccount(false);
        }}
      >
        <Icon size={21} strokeWidth={active ? 2.5 : 1.7} />
        <span>{label}</span>
      </a>
    );
  }
  const nav = (
    <nav className="site-nav" aria-label="主导航">
      {["home", "trending", "subscriptions", "authors"].map(link)}
      <hr />
      {["history", "saved", "liked"].map(link)}
      {admin && link("admin")}
      {subscriptions.length > 0 && (
        <section>
          <hr />
          <h2 className="px-3 py-2 font-semibold">我的订阅</h2>
          {subscriptions.map((a) => (
            <a key={a.id} href={"#@" + a.username} onClick={() => open(false)}>
              <Portrait author={a} className="size-6 text-xs" />
              <span className="truncate">{a.name}</span>
            </a>
          ))}
        </section>
      )}
    </nav>
  );
  return (
    <div
      className={
        watch || manage ? "full" : collapsed ? "collapsed" : "expanded"
      }
    >
      <header className="topbar">
        <div className="flex items-center gap-2">
          <Dialog open={drawer} onOpenChange={open}>
            <DialogTrigger asChild>
              <Button
                variant="ghost"
                size="icon-lg"
                className="rounded-full"
                aria-label="切换导航"
                onClick={(event) => {
                  if (
                    !watch &&
                    !manage &&
                    !matchMedia("(max-width: 1199px)").matches
                  ) {
                    event.preventDefault();
                    toggle(!collapsed);
                  }
                }}
              >
                <Menu className="size-6" />
              </Button>
            </DialogTrigger>
            <DialogContent
              aria-describedby={undefined}
              className="top-0 left-0 block h-dvh w-64 translate-x-0 translate-y-0 overflow-y-auto rounded-none border-none p-3"
            >
              <DialogTitle className="mb-4 pl-3">Neko 导航</DialogTitle>
              {nav}
            </DialogContent>
          </Dialog>
          <Brand />
        </div>
        <SearchBar
          key={location.hash}
          query={route.page === "search" ? route.value : ""}
        />
        <div className="flex items-center justify-end gap-3">
          {admin && (
            <Button
              asChild
              variant="secondary"
              className="hidden rounded-full lg:inline-flex"
            >
              <a href={manage ? "#home" : "#admin"}>
                {manage ? <House /> : <Settings2 />}
                {manage ? "返回首页" : "管理中心"}
              </a>
            </Button>
          )}
          <Dialog open={account} onOpenChange={showAccount}>
            <DialogTrigger asChild>
              <Button
                size="icon"
                className="rounded-full bg-sky-800 hover:bg-sky-700"
                aria-label="账户菜单"
              >
                <Role className="size-5" />
              </Button>
            </DialogTrigger>
            <DialogContent
              aria-describedby={undefined}
              className="gap-2 rounded-2xl bg-popover sm:max-w-xs"
            >
              <DialogTitle className="flex items-center gap-2">
                <Role />
                {admin ? "管理员" : "观众"}
              </DialogTitle>
              <div className="site-nav">
                {["history", "saved", "liked"].map(link)}
                {admin && link("admin")}
              </div>
              <hr />
              <Button
                variant="ghost"
                className="justify-start"
                onClick={() => {
                  showAccount(false);
                  logout().catch(notify);
                }}
              >
                <LogOut />
                退出登录
              </Button>
            </DialogContent>
          </Dialog>
        </div>
      </header>

      {!watch && !manage && (
        <>
          <aside className="sidebar">{nav}</aside>
          <nav className="bottom-nav" aria-label="快捷导航">
            {["home", "trending", "subscriptions", "authors", "history"].map(
              link,
            )}
          </nav>
        </>
      )}
      {children}
    </div>
  );
}
