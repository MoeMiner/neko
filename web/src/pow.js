import { sha256 } from "@noble/hashes/sha2.js";
self.onmessage = ({ data }) => {
  const encoder = new TextEncoder();
  for (let nonce = 0; ; nonce++) {
    const hash = sha256(encoder.encode(data + ":" + nonce));
    if (!hash[0] && hash[1] < 4) {
      self.postMessage(nonce);
      return;
    }
  }
};
