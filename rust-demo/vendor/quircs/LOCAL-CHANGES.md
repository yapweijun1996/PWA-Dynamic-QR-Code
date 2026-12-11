# Local quircs patch

This directory contains the Rust source and package metadata from the published
`quircs` 0.10.3 crate, with its [upstream license](LICENSE) from tag `v0.10.3`.
It is maintained locally only for the experimental Rust demo.

Changes from the published source:

- Decode the ECI assignment's prefix and remaining bits before looking up a
  known assignment, including the two- and three-byte forms. Keep the last raw
  assignment even when it is unknown to the upstream enum.
- Return the typed `UnsupportedMode` error for structured append and FNC1 mode
  indicators after error correction; return an error for other unknown modes.
- Preserve ordered numeric, alphanumeric, byte, Kanji and ECI segments; reject
  truncated character counts and out-of-range numeric/alphanumeric tuples.
- Expose bounded five-point re-extraction of a previously detected candidate;
  the demo only uses it after all single-point candidates have failed.

The decoder also exposes a flattened payload, which is not a substitute for its
segments. Review this patch and its license when upgrading or distributing the
demo.
