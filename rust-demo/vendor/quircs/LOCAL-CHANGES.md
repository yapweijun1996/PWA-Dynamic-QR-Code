# Local quircs patch

This directory contains the Rust source and package metadata from the published
`quircs` 0.10.3 crate, with its [upstream license](LICENSE) from tag `v0.10.3`.
It is maintained locally only for the experimental Rust demo.

Changes from the published source:

- Decode the ECI assignment's prefix and remaining bits before looking up a
  known assignment, including the two- and three-byte forms. Keep the last raw
  assignment and whether any ECI was not UTF-8, even for unknown assignments.
- Return the typed `UnsupportedMode` error for structured append and FNC1 mode
  indicators after error correction; return an error for other unknown modes.

The decoder still flattens segments, exposes only the last ECI, and does
not establish the original encoding of every byte. Review this patch and its
license when upgrading or distributing the demo.
