# ECI segment conformance corpus

`eci-matrices.json` contains ten fixed version 5, error correction M, mask 2 QR Model 2 matrices. They are generated with `qrcodegen` 1.8.0 by the `eci_fixture_generator` example of the [qr-engine crate](https://github.com/yapweijun1996/Pomelo-Stem-Rust/blob/main/engines/document-media/qr-engine/examples/eci_fixture_generator.rs), which now also keeps and checks this corpus. `eci-expectations.json` is the separately authored expected sequence of modes, ECI assignments, bytes, and conservative text policy.

Regenerate the matrices from the qr-engine crate (`cargo run --example eci_fixture_generator`) and copy the result here; review the diff. Run `node tests/test_eci_corpus.js` to independently decode the fixed matrices with jsQR and verify the expected ordered events and bytes. The small text-policy reference validates only the character sets used in these fixtures; jsQR's guessed display text is not used as an encoding oracle.

To check a decoder candidate, run:

```text
node tests/check_eci_candidate.js tests/adapters/current_eci.js
```

The current demo is expected to pass these ten fixtures with the committed `rust-demo/qr_engine.wasm`. The command exits 1 for conformance failures and 2 for invocation or runtime errors. It is not included in the existing CI workflow; passing these fixtures is not complete QR or ECI conformance.

`node tests/check_eci_candidate.js tests/adapters/reference_eci.js` exercises the same checker with the test-only jsQR reference adapter and the corpus's limited explicit text policy. A passing reference run checks the harness and these fixtures; it does not qualify jsQR for arbitrary ECI or mixed encodings.

A CommonJS adapter exports an async factory. The factory returns an object with `async decode({ gray, width, height })` and optional `close()`. `gray` is a tightly packed grayscale `Uint8Array`. For each valid symbol, `decode` returns:

```text
{
  status: 'decoded',
  events: [
    { mode: 'eci', assignment: 26 },
    { mode: 'byte', bytes: Uint8Array },
    { mode: 'numeric', text: '123' },
    { mode: 'alphanumeric', text: 'ABC' }
  ],
  textStatus: 'complete' | 'binary' | 'unsupported_eci' | 'ambiguous' | 'invalid_text',
  text: string | null
}
```

ECI events must retain their numeric assignment and order; byte events must retain bytes without guessing. `text` is returned only when the fixture's defined policy can interpret every segment. The checker compares the full events and expected text policy, and also reports flattened-byte discrepancies when an adapter supplies `flattenedBytes`. It does not execute scanned content.

This corpus is a starting point, not proof of full ISO conformance, exhaustive ECI support, camera reliability, or production readiness. It does not cover malformed symbol bitstreams, all QR modes, every ECI, or real device images. Additional independent encoders and scanners are needed before release.
