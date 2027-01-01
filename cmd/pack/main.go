// Command pack creates an encrypted VOD directory for static hosting.
package main

import (
	"flag"
	"fmt"
	"github.com/MoeMiner/neko/internal/wire"
	"log"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
)

func main() {
	log.SetFlags(0)
	flag.Usage = func() {
		fmt.Fprintln(os.Stderr, "用法: 设置 VIDEO_KEY 后运行 pack 输入.mp4 [输出目录]（需要 FFmpeg）")
	}
	flag.Parse()
	if flag.NArg() < 1 || flag.NArg() > 2 {
		flag.Usage()
		os.Exit(2)
	}
	if err := pack(flag.Arg(0), flag.Arg(1)); err != nil {
		log.Fatal(err)
	}
}

func pack(input, out string) error {
	secret := os.Getenv("VIDEO_KEY")
	if secret == "" {
		return fmt.Errorf("请先设置 VIDEO_KEY，与网站保持一致")
	}
	key := wire.Derive(secret)
	if out == "" {
		out = strings.TrimSuffix(input, filepath.Ext(input)) + ".neko"
	}
	if _, err := os.Lstat(out); !os.IsNotExist(err) {
		return fmt.Errorf("请指定新的输出目录: %s", out)
	}
	source, err := filepath.Abs(input)
	if err != nil {
		return err
	}
	tmp, err := os.MkdirTemp("", "neko-")
	if err != nil {
		return err
	}
	defer os.RemoveAll(tmp)
	cmd := exec.Command("ffmpeg", "-nostdin", "-hide_banner", "-loglevel", "error", "-stats", "-i", source,
		"-map", "0:V:0", "-map", "0:a:0?", "-c:v", "libx264", "-preset", "fast", "-crf", "21", "-pix_fmt", "yuv420p", "-vf", "pad=ceil(iw/2)*2:ceil(ih/2)*2",
		"-force_key_frames", "expr:gte(t,n_forced*6)", "-c:a", "aac", "-f", "hls", "-hls_time", "6", "-hls_playlist_type", "vod", "-hls_segment_filename", "%06d.ts", "index.m3u8")
	cmd.Dir = tmp
	cmd.Stderr = os.Stderr
	if err := cmd.Run(); err != nil {
		return fmt.Errorf("FFmpeg 处理失败: %w", err)
	}
	files, err := os.ReadDir(tmp)
	if err != nil {
		return err
	}
	stage, err := os.MkdirTemp(filepath.Dir(out), ".neko-")
	if err != nil {
		return err
	}
	defer os.RemoveAll(stage)
	for _, f := range files {
		b, err := os.ReadFile(filepath.Join(tmp, f.Name()))
		if err != nil {
			return err
		}
		if err = os.WriteFile(filepath.Join(stage, f.Name()), key.Mask(b), 0644); err != nil {
			return err
		}
	}
	if err = os.Chmod(stage, 0755); err != nil {
		return err
	}
	if err = os.Rename(stage, out); err != nil {
		return err
	}
	fmt.Printf("完成！上传 %s 整个目录，在后台填写 index.m3u8 的完整地址。\n", out)
	return nil
}
