# qr_engine.wasm provenance

`qr_engine.wasm` is the experimental QR engine built from the `qr-engine` crate of [Pomelo-Stem-Rust](https://github.com/yapweijun1996/Pomelo-Stem-Rust) (`engines/document-media/qr-engine`), commit `fac24a995c2d65901ed6873f9762d9056efd3e94`. This directory no longer contains the Rust source; it was moved there, where the contract, tests and unsupported-mode design are maintained.

- SHA-256: `f9b3c535ae2f2ddb19c0e15bcbc2365633c7cb697275ed0cb21088f4b7215e7e` (329,881 bytes)
- Contract version: 11 (7 added text interpretation in the engine, 8 reads light-on-dark symbols by retrying inverted, 9 adds `generate_with` for explicit level, mask and version, 10 adds the payload text of the universal generator and the dynamic `Q1:` code with its classifier, 11 adds the dot transition plan of the code animation; `engine-loader.js` rejects any other version for both the scanner worker and the generator pages)
- `payload-request.js` and `dot-plan.js` are `js/payload-request.classic.cjs` and `js/dot-plan.classic.cjs` of the same commit, copied unchanged (generated there from `js/payload-request.mjs` and `js/dot-plan.mjs`). They prepare the requests for the payload and dot plan exports and are shared by `qr-encoder.js`.
- Build, from that crate's directory: `cargo build --locked --release --target wasm32-unknown-unknown`, then copy `target/wasm32-unknown-unknown/release/qr_engine.wasm` here. Another machine or toolchain may produce different bytes from the same source.
- Contract and behaviour: [CONTRACT.md](https://github.com/yapweijun1996/Pomelo-Stem-Rust/blob/main/engines/document-media/qr-engine/CONTRACT.md); unsupported-mode design: [UNSUPPORTED-MODE-DESIGN.md](https://github.com/yapweijun1996/Pomelo-Stem-Rust/blob/main/engines/document-media/qr-engine/UNSUPPORTED-MODE-DESIGN.md).
- Licences compiled into the module: qrcodegen (MIT), quircs (ISC, locally patched), encoding_rs ((Apache-2.0 OR MIT) AND BSD-3-Clause), and Unicode mapping data (`vendor/unicode/LICENSE` here). Review them before distribution.

To update: rebuild in Pomelo, copy the file, update the commit and hash above, bump the contract number in `engine-loader.js`, `demo.js`, `index.html` and the tests if the contract version changed, and run the checks in the README.
