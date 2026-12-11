# Synthetic QR image condition checks

After building the local Rust/WASM demo, run:

```text
node tests/test_rust_qr_image_conditions.js
```

The test generates six fixed UTF-8 ECI 26 QR codes using the bundled JavaScript
encoder: versions 2, 5 and 10, with M, Q or H correction and masks 0, 2 or 5.
They are rendered at six pixels per module with a four-module quiet zone. The
Rust decoder and independent bundled jsQR decoder receive the same grayscale
images. Every decoded payload and ECI must match the original; undamaged
baselines must be read by both decoders.

Conditions include 15, 30, 45, 90, 180 and 270 degree rotations using nearest
neighbor sampling; dark/light luminance of 10/55 with deterministic noise of
up to four levels, 20/90 with noise of up to eight, and 100/130 with noise of
up to three; an illumination gradient; centered white squares of 3, 6, 9 and
12 modules per side; and a fully covered 7-by-7-module finder pattern. A fixed
seed makes the synthetic noise repeatable. Luminance values are 8-bit values,
not measurements of physical illuminance.

The command reports the number and identities of misses under each condition.
It deliberately does not require every degraded sample to decode, so a passing
exit status means correct baselines and no incorrect returned payloads in these
samples, not that every condition succeeded. This is a small synthetic matrix:
it does not measure real camera noise, glare, focus, motion, perspective,
multiple devices, scanner speed, or an operational success rate.

## Erasure-recovery boundary

An isolated matrix-only investigation of `qrco_reader` 0.1.0 found that known
occlusion regions can help recover some covered symbols, but inaccurate erasure
hints can also produce a successful decode with incorrect bytes. Marking every
module as uncertain caused that candidate to reject otherwise readable grids;
an unhinted success therefore needs to retain precedence. The study
assumed a perfectly sampled grid and supplied the region externally; it did not
show that a camera can reliably infer an opaque region. Erasure recovery is not
part of this demo. In general, Reed–Solomon decoding beyond its guaranteed
correction range can return an incorrect codeword; see the [CMU explanation](https://www.cs.cmu.edu/~realworld/reedsolomon/reed_solomon_codes.html).
Do not treat error correction as application-level integrity or authentication.
