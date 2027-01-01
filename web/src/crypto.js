const encoder = new TextEncoder();
const decoder = new TextDecoder();
const wasm = fetch("/xor.wasm")
  .then((r) => r.arrayBuffer())
  .then((b) => WebAssembly.instantiate(b))
  .then((m) => m.instance.exports)
  .catch(() => null);
const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function mask(buffer, raw) {
  const data = new Uint8Array(buffer);
  const simd = await wasm;
  if (!simd) {
    for (let i = 0; i < data.length; i++) data[i] ^= raw[i % 32];
    return data;
  }
  const { memory, mask } = simd;
  const end = data.length + 32;
  if (memory.buffer.byteLength < end)
    memory.grow(Math.ceil((end - memory.buffer.byteLength) / 65536));
  const view = new Uint8Array(memory.buffer);
  view.set(raw);
  view.set(data, 32);
  mask(end);
  data.set(view.subarray(32, end));
  view.fill(0, 0, end);
  return data;
}
function encode(key, value) {
  return mask(encoder.encode(JSON.stringify(value)).buffer, key);
}
let text, video;
export const media = (b) => mask(b, video);
async function post(path, body, headers = {}) {
  const r = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/octet-stream", ...headers },
    body,
  });
  if (!r.ok) {
    if (r.status === 401 && path === "/api") location.reload();
    throw Error(
      {
        403: "访问密码错误",
        429: "尝试次数过多，请稍后再试",
        422: "保存失败，请检查输入、重名或关联数据",
      }[r.status] || "请求失败，请重试",
    );
  }
  return r.arrayBuffer();
}
async function decode(k, b) {
  return JSON.parse(decoder.decode(await mask(b, k)));
}
async function init(k, b) {
  const data = await decode(k, b);
  text = bytes(data.text);
  video = bytes(data.video);
  return { admin: data.admin };
}
export async function restore() {
  const raw = crypto.getRandomValues(new Uint8Array(32));
  return init(raw, await post("/session", raw));
}
export async function login(password) {
  const id = decoder.decode(await post("/challenge"));
  const { sha256 } = await import("@noble/hashes/sha2.js");
  const k = sha256(encoder.encode(id));
  const worker = new Worker(new URL("./pow.js", import.meta.url), {
    type: "module",
  });
  const nonce = await new Promise((resolve, reject) => {
    worker.onmessage = (e) => resolve(e.data);
    worker.onerror = () => reject(Error("验证失败"));
    worker.postMessage(id);
  }).finally(() => worker.terminate());
  return init(
    k,
    await post("/login", await encode(k, { password, nonce }), {
      "X-Challenge": id,
    }),
  );
}
export async function logout() {
  await post("/logout");
  location.hash = "";
  location.reload();
}
export async function api(action, fields = {}) {
  const response = await post(
    "/api",
    await encode(text, { ...fields, action }),
  );
  if (action === "cover")
    return new Blob([await mask(response, text)], { type: "image/jpeg" });
  return decode(text, response);
}
