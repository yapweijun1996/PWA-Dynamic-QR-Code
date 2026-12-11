# Rust QR demo data contract

This contract describes the local experimental demo. It does not claim full QR or character-set support.

## Generation

- Input is a nonempty, valid Unicode string encoded as at most 600 UTF-8 bytes. Invalid Unicode or oversized input is rejected.
- The encoder produces a QR Model 2 matrix with a UTF-8 ECI assignment of 26 and at least medium error correction. The encoder may boost correction without increasing the symbol version. The host renders the matrix with a four-module quiet zone.
- Generated content is embedded in the QR code and is not encrypted or authenticated.

## Scanning

The worker accepts a tightly packed 8-bit grayscale image, with positive width and height no larger than 640 pixels and a buffer length equal to width multiplied by height. Its response has `status: 'decoded'`, `status: 'unsupported_mode'`, or `status: 'no_decodable_symbol'`. The latter two have `result: null`. Invalid input and engine failures are returned as errors. The first successfully decoded symbol takes precedence over unsupported candidates. A decoded result has these fields:

| Field | Meaning |
| --- | --- |
| `version` | Contract version, currently `2`. |
| `bytes` | `Uint8Array` containing the decoder's flattened payload bytes. |
| `reportedEci` | Last raw ECI assignment in the symbol, or `null` when no ECI was present. Earlier assignments and their segment boundaries are not exposed. |
| `text` | A best-effort UTF-8 interpretation, or `null` when unavailable. |
| `textStatus` | `unverified_utf8` if `text` is present; otherwise `unavailable`. |

`bytes` are the library's decoded payload representation, not QR codewords or necessarily the original bytes of every segment. In particular, numeric, alphanumeric and Kanji segments are interpreted by the decoder. The last ECI does not establish that the whole payload used that encoding. Therefore even valid UTF-8 is labeled an unverified interpretation. If any ECI is not UTF-8, including an unknown assignment, or the bytes are invalid UTF-8, text is unavailable and bytes remain available.

`unsupported_mode` is returned only after error correction identifies a structured-append or FNC1 mode in a candidate and no candidate was decoded. Unknown mode indicators, damaged images and other errors are reported as `no_decodable_symbol`; this does not prove a symbol was absent. In the camera UI, three consecutive unsupported frames stop scanning and show a warning; any different scan status resets the count. This heuristic has synthetic coverage only and is not a device-qualified identity check.

Multiple symbols, mixed encodings, arbitrary ECI assignments and complete binary or segment-level fidelity are not qualified. Scanned content is untrusted; displaying it must not open links or execute actions. Invalid image input returns an error. A loading failure is reported to the caller and the next operation retries initialization. The local worker requests the WASM without the browser HTTP cache and checks its contract version and expected interface to avoid mixing a rebuilt worker with an older local engine. Increment the version in the WASM export, worker check, result shape and page/worker script URLs together when changing this contract.

The proposed ordered-segment candidate interface and its independent test corpus are described in [ECI-CORPUS.md](../tests/fixtures/ECI-CORPUS.md). They are test requirements, not capabilities of this worker.

The design decisions and remaining qualification work are documented in [UNSUPPORTED-MODE-DESIGN.md](UNSUPPORTED-MODE-DESIGN.md).
