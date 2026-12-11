# Proposed scan failure and unsupported-mode contract

Status: **partly implemented for the local experimental demo**. Version 6 of
the [contract](CONTRACT.md) reports typed errors for three known unsupported
modes. It cannot identify every unsupported QR mode, and a null result is not
evidence that a symbol is absent or unsupported.

## Goal and evidence

A future segment-aware decoder should distinguish an unsupported QR mode from
an unreadable image without presenting guesses as facts. In isolated synthetic
image tests, `qrco_reader` 0.1.0 preserved segment boundaries in the existing ten
ECI fixtures and in two adjacent-byte-segment cases. Its image-level
`decode_image` returns `NotDecodable` after candidate failures: tested FNC1
first and second position and a structured-append fragment all reached that
outcome, as did a blank image. Its segment parser currently represents the
unsupported modes as malformed-data errors with a message, rather than a stable
typed unsupported-mode result. The demo instead uses a narrowly patched local
copy of `quircs` 0.10.3: it handles ECI designator lengths before looking up
known values and returns a typed error for mode indicators 3, 5 and 9 after
error correction. See [vendor/quircs/LOCAL-CHANGES.md](vendor/quircs/LOCAL-CHANGES.md).

## Proposed result

The table describes the intended categories. The version-6 worker implements
the first three; input and engine failures currently use the error response
rather than the last two status strings. Segment-level results are described
in the scan contract.

| Status | Evidence required | Suggested user-facing message |
| --- | --- | --- |
| `decoded` | The decoder produced a valid result. | Show the result and its text/encoding status. |
| `no_decodable_symbol` | No candidate was successfully decoded and no stronger typed evidence is available. | Keep scanning; on user stop or timeout, say `No readable QR code found. Check the image and try again.` |
| `unsupported_mode` | A candidate passed error correction and segment parsing reached a **typed** known unsupported mode. | `This QR code uses a format this scanner does not support.` |
| `invalid_frame` | Frame dimensions, pixel buffer, or host input is invalid. | `Could not read the camera image. Try again.` |
| `engine_error` | Loading or an unexpected engine operation failed. | `QR scanner is unavailable. Try again.` |

An unsupported ECI assignment is **not** an unsupported QR mode. Preserve its
assignment and bytes when a symbol was decoded, mark text as unavailable, and
do not present guessed text as verified. A malformed or damaged symbol alone
does not establish an unsupported mode. Never infer a specific mode from a
generic `NotDecodable`, exception message, pixel appearance, or elapsed time.

For an image with multiple candidates, a valid decoded result takes precedence.
Only report `unsupported_mode` when there is typed evidence and no candidate was
successfully decoded. A future multi-symbol API must instead return per-symbol
outcomes. A camera stream may contain transient or competing candidates, so
avoid stopping or flashing a warning on one frame; establish a tested
confirmation policy before enabling the warning. Scanned data must remain
untrusted and must not be executed or opened automatically.

## Implementation prerequisites

1. **Implemented locally:** Extend a decoder with a documented, typed unsupported-mode error
   propagated from error-corrected segment parsing through image detection. Do
   not match upstream error strings or classify all decoding errors as an
   unsupported mode. Specify how successful candidates and failures are
   aggregated before changing the image API.
2. **Implemented locally:** Carry a stable status across Rust, WASM, worker and UI. Define numeric ABI
   values, structured worker results, and contract-version/cache migration
   together. Preserve the existing generation, byte handling, lifecycle and
   input validation behavior.
3. **Partly tested:** Add independently verified fixtures for FNC1 first and second position,
   structured append, an unknown mode, corrupt symbols, no symbol, unsupported
   ECI, and an image containing a valid and an unsupported candidate. Check
   both the low-level status and the visible camera flow, including transient
   frames and retries. Include real camera/device testing before release.
4. **Remaining:** Review the candidate's dependencies, licenses, runtime limits and maintenance;
   complete browser/WASM, compatibility and performance testing. Until then,
   neither this proposal nor its synthetic tests establishes production readiness.
