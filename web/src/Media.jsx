import { useEffect, useRef, useState } from "react";
import { ImageOff, Play } from "lucide-react";
import { api } from "./crypto";
import { Avatar, AvatarImage, AvatarFallback } from "./ui/avatar";
import { ago } from "./library";

const pending = new Map();
function useImage(id, kind) {
  const ref = useRef(null);
  const [src, set] = useState();
  useEffect(() => {
    set(undefined);
    if (!id) return;
    let url,
      active = true;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        const key = kind + ":" + id;
        if (!pending.has(key))
          pending.set(
            key,
            api("cover", { id, kind }).finally(() => pending.delete(key)),
          );
        pending
          .get(key)
          .then((blob) => {
            if (active) {
              url = URL.createObjectURL(blob);
              set(url);
            }
          })
          .catch(() => {
            if (active) set(null);
          });
      },
      { rootMargin: "200px" },
    );
    observer.observe(ref.current);
    return () => {
      active = false;
      observer.disconnect();
      if (url) URL.revokeObjectURL(url);
    };
  }, [id, kind]);
  return [ref, src];
}

export function Cover({ id, kind, className = "" }) {
  const [ref, src] = useImage(id, kind);
  return (
    <div ref={ref} className={"cover " + className}>
      {src ? (
        <img src={src} alt="" />
      ) : src === null ? (
        <ImageOff className="text-muted-foreground" />
      ) : null}
    </div>
  );
}

export function Portrait({ author, className = "" }) {
  const [ref, src] = useImage(author.avatar ? author.id : null, "avatar");
  return (
    <Avatar ref={ref} className={className}>
      {src && <AvatarImage src={src} className="object-cover" alt="" />}
      <AvatarFallback
        style={{ backgroundColor: "hsl(" + author.id * 137.5 + " 40% 37%)" }}
        className="text-[inherit] font-semibold text-white"
      >
        {Array.from(author.name)[0]}
      </AvatarFallback>
    </Avatar>
  );
}

export function VideoCard({ video: v, compact = false, hideAuthor = false }) {
  const href = "#watch/" + v.id,
    channel = "#@" + v.channel.username;
  return (
    <article className={compact ? "video-card compact" : "video-card"}>
      <a href={href} aria-label={v.title} className="group relative block">
        <Cover id={v.id} />
        <span className="absolute inset-0 grid place-items-center bg-black/20 opacity-0 transition-opacity group-hover:opacity-100">
          <Play fill="white" className="size-8" />
        </span>
      </a>
      <div className="flex min-w-0 gap-3">
        {!compact && !hideAuthor && (
          <a aria-label={v.name} href={channel}>
            <Portrait author={v.channel} className="size-9" />
          </a>
        )}
        <div className="min-w-0">
          <a
            href={href}
            className="line-clamp-2 font-semibold leading-snug text-white"
          >
            {v.title}
          </a>
          {!hideAuthor && (
            <a
              href={channel}
              className="mt-1 block truncate text-sm text-muted-foreground hover:text-white"
            >
              {v.name}
            </a>
          )}
          <p className="text-sm text-muted-foreground">
            {v.views.toLocaleString("zh-CN")} 次观看 · {ago(v.created)}
          </p>
        </div>
      </div>
    </article>
  );
}
