import { useEffect, useState } from "react";
import { api } from "../crypto";
import { hourly } from "./data";

export default function Stats({ videos }) {
  const [events, setEvents] = useState(null);
  const [error, fail] = useState("");
  const [offset, setOffset] = useState(0);
  const [video, select] = useState(0);
  useEffect(() => {
    api("stats")
      .then(setEvents)
      .catch((e) => fail(e.message));
  }, []);
  if (error)
    return (
      <p role="alert" className="text-red-400">
        {error}
      </p>
    );
  if (!events) return <p role="status">正在加载统计…</p>;
  const start = Math.floor(Date.now() / 3600000) - 23 - offset * 24;
  const hours = hourly(events, start, video);
  const max = Math.max(1, ...hours.flatMap((h) => [h.login, h.view]));
  const total = (key) => hours.reduce((sum, h) => sum + h[key], 0);
  return (
    <div className="space-y-5 rounded-2xl border bg-card p-4 text-sm tabular-nums sm:p-6">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="mr-auto text-lg font-semibold">每小时活动</h2>
        <select
          className="h-9 rounded-lg border bg-card px-2"
          aria-label="时间段"
          value={offset}
          onChange={(e) => setOffset(Number(e.target.value))}
        >
          {Array.from({ length: 30 }, (_, i) => (
            <option key={i} value={i}>
              {i ? i + " 天前" : "最近 24 小时"}
            </option>
          ))}
        </select>
        <select
          className="h-9 max-w-full rounded-lg border bg-card px-2 sm:max-w-64"
          aria-label="观看范围"
          value={video}
          onChange={(e) => select(Number(e.target.value))}
        >
          <option value={0}>所有视频</option>
          {videos.map((v) => (
            <option key={v.id} value={v.id}>
              {v.title}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-wrap gap-x-6 gap-y-2 font-semibold">
        <p className="text-violet-300">全站登录 {total("login")} 次</p>
        <p className="text-cyan-300">视频观看 {total("view")} 次</p>
      </div>
      <div className="divide-y">
        {hours.toReversed().map(({ hour, login, view }) => (
          <div
            key={hour}
            className="flex items-center gap-2 py-2 text-xs sm:gap-4"
          >
            <time className="text-muted-foreground">
              {new Date(hour * 3600000).toLocaleString("zh-CN", {
                month: "2-digit",
                day: "2-digit",
                hour: "2-digit",
                minute: "2-digit",
                hour12: false,
              })}
            </time>
            <div className="flex-1 space-y-1">
              <div
                className="h-1.5 rounded-full bg-violet-400"
                style={{ width: (100 * login) / max + "%" }}
              />
              <div
                className="h-1.5 rounded-full bg-cyan-400"
                style={{ width: (100 * view) / max + "%" }}
              />
            </div>
            <span className="min-w-12 text-right text-violet-300">
              登录 {login}
            </span>
            <span className="min-w-12 text-right text-cyan-300">
              观看 {view}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
