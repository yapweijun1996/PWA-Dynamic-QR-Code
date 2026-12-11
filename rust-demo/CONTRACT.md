# Rust QR demo data contract

This contract describes the local experimental demo. It does not claim full QR or character-set support.

## Generation

- Input is a nonempty, valid Unicode string encoded as at most 600 UTF-8 bytes. Invalid Unicode or oversized input is rejected.
- The encoder produces a QR Model 2 matrix with a UTF-8 ECI assignment of 26 and at least medium error correction. The encoder may boost correction without increasing the symbol version. The host renders the matrix with a four-module quiet zone.
- Generated content is embedded in the QR code and is not encrypted or authenticated.

## Scanning

The worker accepts a tightly packed 8-bit grayscale image, with positive width and height no larger than 640 pixels and a buffer length equal to width multiplied by height. The first successfully decoded symbol is returned. The worker responds with `result: null` if no symbol is decoded, or with this versioned result:

| Field | Meaning |
| --- | --- |
| `version` | Contract version, currently `1`. |
| `bytes` | `Uint8Array` containing the decoder's flattened payload bytes. |
| `reportedEci` | ECI assignment reported by the decoder, or `null` when it did not report a recognized assignment. |
| `text` | A best-effort UTF-8 interpretation, or `null` when unavailable. |
| `textStatus` | `unverified_utf8` if `text` is present; otherwise `unavailable`. |

`bytes` are the library's decoded payload representation, not QR codewords or necessarily the original bytes of every segment. In particular, numeric, alphanumeric and Kanji segments are interpreted by the decoder. The decoder exposes one recognized ECI value rather than segment-level encoding metadata. A `null` ECI can mean that no ECI was present **or** that the assignment was not recognized; a reported value also does not establish that the whole payload used that encoding. Therefore even valid UTF-8 is labeled an unverified interpretation. For a recognized non-UTF-8 ECI or invalid UTF-8, text is unavailable and bytes remain available.

Multiple symbols, mixed encodings, arbitrary ECI assignments and complete binary or segment-level fidelity are not qualified. Scanned content is untrusted; displaying it must not open links or execute actions. Invalid image input returns an error. A loading failure is reported to the caller and the next operation retries initialization. The local worker requests the WASM without the browser HTTP cache and checks its contract version and expected interface to avoid mixing a rebuilt worker with an older local engine. Increment the version in the WASM export, worker check, result shape and page/worker script URLs together when changing this contract.

The proposed ordered-segment candidate interface and its independent test corpus are described in [ECI-CORPUS.md](../tests/fixtures/ECI-CORPUS.md). They are test requirements, not capabilities of this version-1 worker.

The proposed distinction between unsupported QR modes and other scan failures is documented in [UNSUPPORTED-MODE-DESIGN.md](UNSUPPORTED-MODE-DESIGN.md). It is not implemented by the current decoder.
