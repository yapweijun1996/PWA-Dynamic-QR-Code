# qr_engine.wasm provenance

`qr_engine.wasm` is the experimental QR engine built from the `qr-engine` crate of [Pomelo-Stem-Rust](https://github.com/yapweijun1996/Pomelo-Stem-Rust) (`engines/document-media/qr-engine`), commit `d37ff8fc9c23de29dba346b53b235267edae8b61`. This directory no longer contains the Rust source; it was moved there, where the contract, tests and unsupported-mode design are maintained.

- SHA-256: `7248ba8224f0c6fd18e435eb5d9cfc5f2aba274dd29c0a2156fbf6489d0d61ed` (326,148 bytes)
- Contract version: 10 (7 added text interpretation in the engine, 8 reads light-on-dark symbols by retrying inverted, 9 adds `generate_with` for explicit level, mask and version, 10 adds the payload text of the universal generator and the dynamic `Q1:` code with its classifier; `engine-loader.js` rejects any other version for both the scanner worker and the generator pages)
- `payload-request.js` is `js/payload-request.classic.cjs` of the same commit, copied unchanged (it is generated from `js/payload-request.mjs` there). It prepares the requests for the payload exports and is shared by `qr-encoder.js`.
- Build, from that crate's directory: `cargo build --locked --release --target wasm32-unknown-unknown`, then copy `target/wasm32-unknown-unknown/release/qr_engine.wasm` here. Another machine or toolchain may produce different bytes from the same source.
- Contract and behaviour: [CONTRACT.md](https://github.com/yapweijun1996/Pomelo-Stem-Rust/blob/main/engines/document-media/qr-engine/CONTRACT.md); unsupported-mode design: [UNSUPPORTED-MODE-DESIGN.md](https://github.com/yapweijun1996/Pomelo-Stem-Rust/blob/main/engines/document-media/qr-engine/UNSUPPORTED-MODE-DESIGN.md).
- Licences compiled into the module: qrcodegen (MIT), quircs (ISC, locally patched), encoding_rs ((Apache-2.0 OR MIT) AND BSD-3-Clause), and Unicode mapping data (`vendor/unicode/LICENSE` here). Review them before distribution.

To update: rebuild in Pomelo, copy the file, update the commit and hash above, bump the contract number in `engine-loader.js`, `demo.js`, `index.html` and the tests if the contract version changed, and run the checks in the README.
