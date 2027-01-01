import { useEffect, useRef, useState } from "react";
import { ImagePlus, Trash2 } from "lucide-react";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Textarea } from "../ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "../ui/dialog";
import { api } from "../crypto";
import { imageData, prepare } from "./data";

function Picture({ label, existing, required, removable, file, change }) {
  const input = useRef(null);
  const [src, setSrc] = useState("");
  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return (
    <div className="flex items-center gap-3">
      <div
        className={`grid shrink-0 place-items-center overflow-hidden bg-muted text-muted-foreground [&_img]:size-full [&_img]:object-cover ${label === "头像" ? "size-14 rounded-full" : "h-14 w-24 rounded-lg"}`}
      >
        {file ? (
          <img alt={label + "预览"} src={src || undefined} />
        ) : file !== "" && existing ? (
          existing
        ) : (
          <ImagePlus size={20} />
        )}
      </div>
      <label className="min-w-0 flex-1">
        {label}
        <Input
          ref={input}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          required={required}
          onChange={(e) => change(e.target.files[0])}
        />
      </label>
      {removable && (file || existing) && (
        <Button
          type="button"
          size="icon"
          variant="ghost"
          aria-label={(file === "" ? "还原" : "移除") + label}
          onClick={() => {
            input.current.value = "";
            change(file === "" ? undefined : "");
          }}
        >
          {file === "" ? "还原" : <Trash2 />}
        </Button>
      )}
    </div>
  );
}

export default function Editor({
  item,
  video,
  deleting,
  authors,
  Cover,
  close,
  done,
}) {
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState("");
  const [avatar, setAvatar] = useState();
  const [cover, setCover] = useState();
  const noun = video ? "视频" : "作者";
  const action = deleting ? "删除" : item.id ? "编辑" : "新增";
  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    fail("");
    try {
      if (deleting)
        await api(video ? "deleteVideo" : "deleteAuthor", { id: item.id });
      else {
        const data = prepare(
          { ...Object.fromEntries(new FormData(e.currentTarget)), id: item.id },
          authors,
          location.protocol === "https:",
        );
        data.cover = await imageData(cover);
        if (!video) data.avatar = await imageData(avatar);
        await api(video ? "video" : "author", data);
      }
    } catch (err) {
      fail(err.message);
      setBusy(false);
      return;
    }
    await done(noun + (deleting ? "已删除" : "已保存"));
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) close();
      }}
    >
      <DialogContent
        showCloseButton={!busy}
        className="grid-cols-1 max-h-[90dvh] overflow-y-auto rounded-2xl bg-card sm:max-w-xl"
      >
        <DialogTitle>
          {action}
          {noun}
        </DialogTitle>
        <DialogDescription className="break-all">
          {deleting
            ? `确认删除「${item.title || item.name}」${video ? "及其全部评论" : ""}？此操作无法撤销。`
            : "图片支持 JPEG、PNG、WebP，每张最大 8 MiB。"}
        </DialogDescription>
        <form className="min-w-0 space-y-4 text-sm" onSubmit={submit}>
          {!deleting && (
            <fieldset
              disabled={busy}
              className="min-w-0 space-y-4 [&_label]:block [&_label>*]:mt-1.5"
            >
              {video ? (
                <>
                  <label>
                    视频标题
                    <Input
                      required
                      name="title"
                      defaultValue={item.title}
                      maxLength={150}
                    />
                  </label>
                  <label>
                    作者
                    <select
                      className="block h-9 w-full rounded-md border border-input bg-card px-2"
                      name="author"
                      defaultValue={item.author ?? ""}
                      required
                    >
                      <option value="">请选择作者</option>
                      {authors.map((a) => (
                        <option value={a.id} key={a.id}>
                          {a.name} · @{a.username}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    视频资源 URL
                    <Input
                      required
                      type="url"
                      name="url"
                      maxLength={4096}
                      placeholder="https://cdn.example.com/movie/index.m3u8"
                      defaultValue={item.url}
                    />
                  </label>
                  <Picture
                    label="视频封面"
                    file={cover}
                    change={setCover}
                    required={!item.id}
                    existing={
                      item.id && <Cover className="size-full" id={item.id} />
                    }
                  />
                  <label>
                    标签
                    <Input
                      name="tags"
                      defaultValue={item.tags?.join("，")}
                      placeholder="用逗号分隔多个标签"
                    />
                  </label>
                </>
              ) : (
                <>
                  <label>
                    作者名称
                    <Input
                      required
                      name="name"
                      defaultValue={item.name}
                      maxLength={60}
                    />
                  </label>
                  <label>
                    用户名
                    <Input
                      required
                      name="username"
                      defaultValue={item.username}
                      maxLength={40}
                      placeholder="英文字母、数字、下划线或短横线，不含 @"
                    />
                  </label>
                  <Picture
                    label="头像"
                    file={avatar}
                    change={setAvatar}
                    removable
                    existing={
                      !!item.avatar && (
                        <Cover
                          className="size-full"
                          id={item.id}
                          kind="avatar"
                        />
                      )
                    }
                  />
                  <Picture
                    label="主页封面"
                    file={cover}
                    change={setCover}
                    removable
                    existing={
                      !!item.cover && (
                        <Cover
                          className="size-full"
                          id={item.id}
                          kind="banner"
                        />
                      )
                    }
                  />
                </>
              )}
              <label>
                {noun}描述
                <Textarea
                  name="description"
                  rows={4}
                  defaultValue={item.description}
                />
              </label>
            </fieldset>
          )}
          {error && (
            <p role="alert" className="text-red-400">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button
              variant="ghost"
              type="button"
              disabled={busy}
              onClick={close}
            >
              取消
            </Button>
            <Button
              disabled={busy}
              variant={deleting ? "destructive" : "default"}
            >
              {busy ? "处理中…" : deleting ? "确认删除" : "保存"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
