import { useRef, useState, useEffect } from "react";
import Hls from "hls.js";
import { media } from "./crypto";

class NekoLoader extends Hls.DefaultConfig.loader {
  load(context, config, callbacks) {
    const playlist = context.responseType !== "arraybuffer";
    super.load({ ...context, responseType: "arraybuffer" }, config, {
      ...callbacks,
      onProgress: undefined,
      onSuccess: async (response, stats, _, xhr) => {
        let data;
        try {
          const decrypted = await media(response.data);
          data = playlist
            ? new TextDecoder().decode(decrypted)
            : decrypted.buffer;
        } catch {
          if (!this.closed)
            callbacks.onError(
              { code: 0, text: "解密失败" },
              context,
              xhr,
              stats,
            );
          return;
        }
        if (!this.closed) callbacks.onProgress?.(stats, context, data, xhr);
        if (!this.closed)
          callbacks.onSuccess({ ...response, data }, stats, context, xhr);
      },
    });
  }
  abort() {
    this.closed = true;
    super.abort();
  }
  destroy() {
    this.closed = true;
    super.destroy();
  }
}

export default function Player({ url, onWatch }) {
  const ref = useRef(null);
  const watched = useRef(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!Hls.isSupported()) {
      setError("请使用支持 MSE 的新版浏览器");
      return;
    }
    const hls = new Hls({
      loader: NekoLoader,
      maxBufferLength: 24,
      progressive: false,
    });
    hls.on(Hls.Events.ERROR, (_, e) => {
      if (e.fatal) setError("播放失败，请检查资源地址、跨域设置和视频密钥");
    });
    hls.attachMedia(ref.current);
    hls.loadSource(url);
    return () => hls.destroy();
  }, [url]);
  return (
    <div className="screen">
      <video
        ref={ref}
        controls
        playsInline
        autoPlay
        onPlaying={() => {
          if (!watched.current) {
            watched.current = true;
            onWatch();
          }
        }}
      />
      {error && <p>{error}</p>}
    </div>
  );
}
