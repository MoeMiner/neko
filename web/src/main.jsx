import { Suspense, lazy, useEffect, useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Eye,
  EyeOff,
  LockKeyhole,
  LoaderCircle,
  ArrowRight,
  ShieldCheck,
  X,
} from "lucide-react";
import { api, login, restore } from "./crypto";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Skeleton } from "./ui/skeleton";
import { catalog, parseRoute, readLists, toggle } from "./library";
import Shell, { Brand, pages } from "./Shell";
import { Browse, Empty } from "./Browse";
import { Cover } from "./Media";
import Watch from "./Watch";
import "./style.css";

const Admin = lazy(() => import("./Admin"));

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
      <form
        onSubmit={submit}
        className="w-full max-w-sm rounded-3xl border border-white/15 bg-background/95 p-7 shadow-2xl backdrop-blur-xl sm:p-9"
      >
        <Brand />
        <h1 className="mt-9 mb-2 text-3xl font-bold">欢迎回来</h1>
        <p className="mb-7 text-sm text-muted-foreground">
          输入访问密码，进入 Neko 私人影院
        </p>
        <label htmlFor="password" className="text-sm font-medium">
          访问密码
        </label>
        <div className="relative mt-2">
          <LockKeyhole className="absolute top-3.5 left-3 size-5 text-muted-foreground" />
          <Input
            className="h-12 rounded-xl px-11"
            id="password"
            name="password"
            type={show ? "text" : "password"}
            autoComplete="current-password"
            required
            placeholder="请输入密码"
            maxLength={512}
          />
          <Button
            className="absolute top-1.5 right-1 rounded-full"
            variant="ghost"
            size="icon"
            type="button"
            aria-label={show ? "隐藏密码" : "显示密码"}
            onClick={() => reveal(!show)}
          >
            {show ? <EyeOff /> : <Eye />}
          </Button>
        </div>
        {error && (
          <p role="alert" className="mt-3 text-sm text-red-300">
            {error}
          </p>
        )}
        <Button
          disabled={busy}
          className="mt-5 h-12 w-full rounded-full text-base font-bold"
        >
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
        <p className="mt-6 flex items-center justify-center gap-2 text-xs text-muted-foreground">
          <ShieldCheck size={15} />
          登录时自动完成安全验证
        </p>
      </form>
    </main>
  );
}

function Loading() {
  return (
    <div className="gallery py-6" role="status" aria-label="加载中">
      {Array.from({ length: 8 }, (_, i) => (
        <div key={i}>
          <Skeleton className="aspect-video rounded-xl" />
          <Skeleton className="mt-4 h-5 w-4/5" />
          <Skeleton className="mt-2 h-4 w-2/5" />
        </div>
      ))}
    </div>
  );
}

function Library({ admin }) {
  const [data, set] = useState();
  const request = useRef(0);
  const [hash, go] = useState(location.hash);
  const [error, fail] = useState("");
  const notify = (e) => fail(e.message);
  const [lists, store] = useState(() => {
    try {
      return readLists(localStorage.getItem("neko"));
    } catch {
      return readLists();
    }
  });
  function update(key, id) {
    try {
      const current = readLists(localStorage.getItem("neko"));
      const next = toggle(current, key, id);
      localStorage.setItem("neko", JSON.stringify(next));
      store(next);
    } catch {
      store(toggle(lists, key, id));
      fail("浏览器禁止本地存储");
    }
  }
  async function refresh() {
    const revision = ++request.current;
    const [rows, authors] = await Promise.all([
      api("videos"),
      api("authors").catch((error) => ({ error })),
    ]);
    // Older servers only expose the author directory to administrators.
    if (authors.error && (admin || rows[0]?.username)) throw authors.error;
    if (revision === request.current)
      set(catalog(rows, authors.error ? [] : authors));
  }
  useEffect(() => {
    refresh().catch(notify);
    function change() {
      go(location.hash);
      window.scrollTo(0, 0);
    }
    function syncLists(event) {
      if (
        event.storageArea === localStorage &&
        (event.key === "neko" || event.key === null)
      )
        store(readLists(localStorage.getItem("neko")));
    }
    window.addEventListener("storage", syncLists);
    window.addEventListener("hashchange", change);
    return () => {
      window.removeEventListener("storage", syncLists);
      window.removeEventListener("hashchange", change);
    };
  }, []);
  const route = parseRoute(hash, admin);
  const current =
    route.page === "watch" && data?.videos.find((v) => v.id === route.value);
  const props = { ...data, admin, lists, update, refresh, notify };
  return (
    <Shell {...props} route={route} authors={data?.authors ?? []}>
      {data && error && (
        <button
          role="alert"
          className="fixed top-16 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-xl bg-white p-3 text-sm text-black shadow"
          onClick={() => fail("")}
        >
          {error}
          <X size={16} />
        </button>
      )}
      {!data ? (
        <main className="feed">
          {error ? (
            <Empty title="加载失败">
              <p role="alert">{error}</p>
              <Button
                onClick={() => {
                  fail("");
                  refresh().catch(notify);
                }}
              >
                重试
              </Button>
            </Empty>
          ) : (
            <Loading />
          )}
        </main>
      ) : route.page === "admin" ? (
        <Suspense fallback={<Loading />}>
          <div className="admin-legacy mx-auto max-w-screen-2xl px-4 pb-10 md:px-8">
            <Admin {...props} Cover={Cover} />
          </div>
        </Suspense>
      ) : current ? (
        <Watch key={current.id} video={current} {...props} />
      ) : (
        <main className="feed">
          <Browse
            key={hash}
            route={route}
            title={pages[route.page]?.[0]}
            {...props}
          />
        </main>
      )}
    </Shell>
  );
}

function App() {
  const [user, enter] = useState();
  useEffect(() => {
    restore()
      .then(enter)
      .catch(() => enter(null));
  }, []);
  if (user === undefined)
    return (
      <LoaderCircle
        className="m-auto mt-[40vh] animate-spin"
        aria-label="加载中"
      />
    );
  return user ? <Library admin={user.admin} /> : <Gate enter={enter} />;
}
createRoot(document.getElementById("root")).render(<App />);
