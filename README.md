# Neko

中文私人视频站。Go 提供静态页面与 API，SQLite 保存视频元数据、压缩封面、评论和按小时汇总的统计。React 使用 shadcn/ui、hls.js 和 WebAssembly SIMD。视频文件由独立静态服务器托管。

## 部署

部署主机只需要 Docker 和 Docker Compose v2。仓库已包含前端静态资源和 WASM。先在仓库根目录创建 `.env`，填入四个独立的非空值。

```dotenv
USER_PASSWORD=
ADMIN_PASSWORD=
TEXT_KEY=
VIDEO_KEY=
NEKO_PORT=8080
NEKO_BIND=127.0.0.1
PUBLIC_URL=
SECURE_COOKIE=false
TRUSTED_PROXY_IP=
```

首次部署或拉取更新后，在仓库根目录执行以下命令。

```sh
docker compose up -d --build
```

打开 http://localhost:8080 。默认只在本机发布端口，通过 NEKO_BIND 可指定绑定地址。修改 NEKO_PORT 可更换宿主端口。容器内固定监听 8080，命名卷 neko-data 挂载到 /app/data。容器使用非 root 用户和只读根文件系统。备份时停止服务并复制整个数据卷，同时另行保存视频目录与 VIDEO_KEY。

直接运行后端需要 Go 1.26.4+。将上面的密码和密钥导出为环境变量，然后在根目录运行 `go run .`。使用 `go test ./...` 执行测试。

对外提供服务时使用 HTTPS，设置 SECURE_COOKIE=true。如果使用反向代理，将 TRUSTED_PROXY_IP 设为 Go 实际看到的直接代理 IP，并由代理用客户端地址**覆盖** X-Real-IP。默认按 TCP 来源地址限流。

## 前端开发

修改前端后，在开发机使用 Node.js 24 从仓库根目录执行以下命令，将 `web/dist` 的新增、更新和删除与源码一起提交。CI 会重新构建并检查产物是否同步。

```sh
npm --prefix web ci
npm --prefix web run build
git add -A web/dist
```

## 链接预览

使用反向代理时建议设置 `PUBLIC_URL=https://neko.example.com`（替换为实际对外域名，可含端口），重建容器后生效。留空时根据请求 Host 和 HTTPS 设置生成绝对地址。Discord 等服务需能匿名访问首页和 `/neko-share.jpg`。分享任何站内链接均显示统一品牌卡片，视频标题、封面和评论仍需登录后获取。

## 发布视频

1. 在打包端安装 Go 和带 libx264 的 FFmpeg。执行 `./pack.sh "我的视频.mp4" movie-001`，按提示输入站点 VIDEO_KEY。也可提前导出该环境变量。输出目录必须尚未存在，省略时默认使用同名 .neko 目录。
2. 打包器转码为 H.264/AAC，将约 6 秒一片的 HLS 点播内容写入临时目录，然后逐个 XOR 处理播放列表和 TS 分片。确保临时盘有足够空间。也可以执行 `go build -o pack ./cmd/pack`，在带 FFmpeg 和 VIDEO_KEY 环境变量的机器上直接运行 `./pack input.mp4 movie-001`。
3. 将整个 movie-001 目录上传到文件服务器，保留文件名与相对路径。为播放列表和分片允许来自站点域名的跨域 GET，并按二进制原样返回。例如在 Nginx 静态目录设置以下响应头，替换为实际站点源。

   ```nginx
   add_header Access-Control-Allow-Origin "https://neko.example.com" always;
   ```

4. 用管理员密码登录，打开「管理中心 → 作者」创建作者。在「视频」中新增视频，填写完整地址，例如 `https://cdn.example.com/movie-001/index.m3u8`。上传不超过 8 MiB、2400 万像素的 JPEG、PNG 或 WebP 封面。服务端将长边限制到 960 像素并压缩为 JPEG。删除视频会删除关联评论，外部文件由文件服务器管理。
5. 用普通密码登录即可搜索、筛选、播放和评论。播放器需要支持 MSE 或 Managed Media Source 的现代浏览器。喜欢、收藏和观看历史保存在当前浏览器的本地存储中，同一浏览器配置下共用。评论显示角色。

## 数据与访问

- 每个文件和每条内容消息从密钥首字节开始循环 XOR。两把站点密钥分别由 VIDEO_KEY 和 TEXT_KEY 的 UTF-8 字节经 SHA-256 派生。修改 VIDEO_KEY 后需要重新打包已有视频。封面直接传输 XOR 后的 JPEG 字节。浏览器按需加载封面和视频分片，在缺少 WASM SIMD 时回退到 JavaScript。
- 登录前仅提供公开的页面外壳、静态界面资源和随机挑战。登录用挑战派生的临时掩码，恢复会话用客户端随机掩码。认证后浏览器获得两把派生密钥。XOR 用于避免公开爬虫直接读到内容，链路保密依靠 HTTPS。
- 登录时由 Web Worker 自动计算一次性 SHA-256 工作量证明。服务端使用进程启动时随机生成的密钥对挑战进行 HMAC-SHA256 签名，绑定 IP，有效期 2 分钟。签发无需保存挑战，通过工作量验证后记录已用凭证，防止重复提交。滚动 10 分钟内每 IP 失败 8 次或全站失败 100 次时暂停新登录，直到计数降至阈值以下。会话有效期 24 小时，会话和限流状态在进程重启时清空。
- 统计按小时记录成功登录次数和首次开始播放次数，管理页可查看最近 30 天的小时数据和每部视频的累计观看次数。时间按浏览器本地时区显示。
