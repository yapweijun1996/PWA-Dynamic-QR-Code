# qr_engine.wasm provenance

`qr_engine.wasm` is the experimental QR engine built from the `qr-engine` crate of [Pomelo-Stem-Rust](https://github.com/yapweijun1996/Pomelo-Stem-Rust) (`engines/document-media/qr-engine`), commit `78581e477a311aa5581ac55295c65a1700b85118`. This directory no longer contains the Rust source; it was moved there, where the contract, tests and unsupported-mode design are maintained.

- SHA-256: `c46a7cb951fcef60d86e01d2e230406308877760ebc78bab1af1fd40750b53be` (286,724 bytes)
- Contract version: 8 (7 added text interpretation in the engine, 8 reads light-on-dark symbols by retrying inverted; this worker rejects any other version)
- Build, from that crate's directory: `cargo build --locked --release --target wasm32-unknown-unknown`, then copy `target/wasm32-unknown-unknown/release/qr_engine.wasm` here. Another machine or toolchain may produce different bytes from the same source.
- Contract and behaviour: [CONTRACT.md](https://github.com/yapweijun1996/Pomelo-Stem-Rust/blob/main/engines/document-media/qr-engine/CONTRACT.md); unsupported-mode design: [UNSUPPORTED-MODE-DESIGN.md](https://github.com/yapweijun1996/Pomelo-Stem-Rust/blob/main/engines/document-media/qr-engine/UNSUPPORTED-MODE-DESIGN.md).
- Licences compiled into the module: qrcodegen (MIT), quircs (ISC, locally patched), encoding_rs ((Apache-2.0 OR MIT) AND BSD-3-Clause), and Unicode mapping data (`vendor/unicode/LICENSE` here). Review them before distribution.

To update: rebuild in Pomelo, copy the file, update the commit and hash above, bump the contract number in `worker.js`, `demo.js`, `index.html` and the tests if the contract version changed, and run the checks in the README.
