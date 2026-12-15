# Single-byte mapping data

The shared QR text decoder's generated IBM437 and ISO-8859 tables are derived from Python's
standard codecs. Every byte has been independently checked against the
[Unicode Consortium mapping files](https://www.unicode.org/Public/MAPPINGS/),
including the Microsoft CP437 mapping hosted there. The Unicode data license is
provided in [LICENSE](LICENSE).

From the repository root, run:

```text
python rust-demo/scripts/generate-single-byte-tables.py --check
node tests/test_rust_qr_single_byte_tables.js
```

The first command verifies the generated block in `qr-text.js`. The second compares all
256 byte values for every supported assignment against SHA-256 hashes generated
independently from the Unicode mapping files. Each hash covers the compact JSON
array of Unicode code points in byte order, using `-1` for undefined bytes.
The fixtures record the source URL for each mapping. Neither check needs network
access. To regenerate the shared block from Python's codecs, omit `--check` and
review the resulting change against the reference hashes.
