# ECI segment conformance corpus

`eci-matrices.json` contains ten fixed version 5, error correction M, mask 2 QR Model 2 matrices. They are generated with `qrcodegen` 1.8.0 by `rust-demo/examples/eci_fixture_generator.rs`. `eci-expectations.json` is the separately authored expected sequence of modes, ECI assignments, bytes, and conservative text policy.

To check reproducibility or regenerate the matrices from the repository root with the pinned toolchain and native linker:

```text
node tests/generate_eci_corpus.js --check
node tests/generate_eci_corpus.js
```

The first command is read-only; the second replaces the generated matrix file. Review its diff. Run `node tests/test_eci_corpus.js` to independently decode the fixed matrices with jsQR and verify the expected ordered events and bytes. The small text-policy reference validates only the character sets used in these fixtures; jsQR's guessed display text is not used as an encoding oracle.

To check a decoder candidate, run:

```text
node tests/check_eci_candidate.js tests/adapters/current_eci.js
```

This command is **expected to fail** for the current version-1 decoder because it does not return ordered segments and has known multi-byte ECI failures. It exits 1 for conformance failures and 2 for invocation or runtime errors. It is not included in the existing CI workflow and does not claim that the current implementation conforms.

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
