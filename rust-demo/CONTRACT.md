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
| `version` | Contract version, currently `6`. |
| `bytes` | `Uint8Array` containing the decoder's flattened payload bytes. |
| `segments` | Ordered ECI, numeric, alphanumeric, byte and Kanji segments described below. |
| `reportedEci` | Last raw ECI assignment, or `null` when no ECI was present. Use `segments` for all assignments and their positions. |
| `text` | Interpreted text when all segments match the supported policy; otherwise `null`. |
| `textStatus` | `complete`, `ambiguous`, `binary`, `unsupported_eci`, `invalid_text`, or `unsupported_kanji`. |
| `guessedText` | A separately labeled UTF-8 guess only for valid UTF-8 with no ECI and no Kanji; otherwise `null`. This is not verified text. |

`segments` contains `{ mode: 'eci', assignment }`, `{ mode: 'byte', bytes }`, `{ mode: 'numeric' | 'alphanumeric', text }`, and `{ mode: 'kanji', bytes }`. Byte segments retain their original bytes; Kanji segments contain reconstructed Shift-JIS bytes. Numeric and alphanumeric segments contain the decoded characters. The flattened `bytes` are the concatenation of those representations, not raw QR codewords. Each segment boundary and ECI assignment is preserved, including unknown assignments. ECI remains in effect for subsequent byte segments until the next ECI.

Text interpretation supports ECI 0 and 2 (IBM437); 1 and 3 (ISO-8859-1); 4–13 (ISO-8859-2 through ISO-8859-11); 15–18 (ISO-8859-13 through ISO-8859-16); 20 (Shift_JIS); 21–24 (Windows-1250, 1251, 1252 and 1256); 25 (UTF-16BE); 26 (UTF-8); 27 (ASCII); 28 (Big5); 29 (GB18030); 30 (EUC-KR); and the invariant printable subset of ECI 170. ECI 14 remains unsupported. QR Kanji is interpreted as Shift_JIS. Consecutive byte segments under one assignment are decoded as one byte stream, so a character can span those boundaries. Byte data under ECI 899 yields `binary`; under another unsupported ECI or when the runtime lacks its decoder it yields `unsupported_eci`; unavailable Shift_JIS for Kanji yields `unsupported_kanji`; invalid or undefined bytes yield `invalid_text`; and bytes before an ECI yield `ambiguous`. No partial text is returned for these states. A valid UTF-8 guess for a symbol without ECI is exposed only through `guessedText` and is labeled unverified in the UI. Other character sets are not implemented.

ECI numbers follow the [ZXing character-set table](https://github.com/zxing/zxing/blob/master/core/src/main/java/com/google/zxing/common/CharacterSetECI.java). IBM437 and ISO-8859 use fixed mappings checked against [Unicode mapping files](https://www.unicode.org/Public/MAPPINGS/), including control characters and undefined bytes; the [Unicode license](vendor/unicode/LICENSE) applies to the mapping data. Other browser text decoding uses [WHATWG encoding mappings](https://encoding.spec.whatwg.org/); Windows-1252 is mapped explicitly to avoid runtime differences. These mappings can differ from other codec implementations: for example, Shift_JIS bytes `81 60` decode as U+FF5E under WHATWG. Raw segment bytes remain available for consumers needing a different mapping. UTF-8 and UTF-16BE byte-order marks are preserved as text. This policy does not establish full ISO ECI conformance.

`unsupported_mode` is returned only after error correction identifies a structured-append or FNC1 mode in a candidate and no candidate was decoded. Unknown mode indicators, damaged images and other errors are reported as `no_decodable_symbol`; this does not prove a symbol was absent. In the camera UI, three consecutive unsupported frames stop scanning and show a warning; any different scan status resets the count. This heuristic has synthetic coverage only and is not a device-qualified identity check.

The decoder first checks all candidates using one sample per module. If none succeeds, it re-extracts up to four candidates that failed for reasons other than a known unsupported mode, using a five-point majority per module. It reuses the detected grid and threshold; it does not retry when no grid was detected. A successful single-point candidate always takes precedence. This fallback may recover isolated sampling noise but cannot guarantee recovery from missing or obscured information; decoded content is still untrusted.

Multiple-symbol handling, arbitrary ECI text conversion, all QR modes and complete standards conformance are not qualified. Scanned content is untrusted; displaying it must not open links or execute actions. Invalid image input returns an error. A loading failure is reported to the caller and the next operation retries initialization. The local worker requests the WASM without the browser HTTP cache and checks its contract version and expected interface to avoid mixing a rebuilt worker with an older local engine. Increment the version in the WASM export, worker check, result shape and page/worker script URLs together when changing this contract.

The independent ordered-segment test corpus is described in [ECI-CORPUS.md](../tests/fixtures/ECI-CORPUS.md).

The design decisions and remaining qualification work are documented in [UNSUPPORTED-MODE-DESIGN.md](UNSUPPORTED-MODE-DESIGN.md).
