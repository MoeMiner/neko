package wire

import "crypto/sha256"

type Key [32]byte

func Derive(secret string) Key { return sha256.Sum256([]byte(secret)) }

// Mask applies the same reversible XOR to each independent payload.
func (k Key) Mask(data []byte) []byte {
	for i := range data {
		data[i] ^= k[i%len(k)]
	}
	return data
}
