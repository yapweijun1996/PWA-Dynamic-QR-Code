# Dynamic QR Code

A browser-only dynamic QR generator and web scanner. There is no backend, database, account, or attendance integration. QR generation and scanning happen on the device; scanned data is displayed locally and links are not opened automatically.

Open `index.html` to generate a code, and open `qr-scanner.html` on a camera-equipped device to scan it. Camera access requires permission and a secure context, such as HTTPS or localhost. For a local preview, run `python -m http.server 8000 --bind 127.0.0.1` in this directory, then visit `http://localhost:8000/`. To scan from another device, serve the files over HTTPS on an accessible host.

Codes refresh every four seconds and contain a random 256-bit value and an expiry timestamp. The scanner keeps looking when it encounters an expired or malformed dynamic code; it also displays ordinary QR codes. Expiry relies on the scanner's clock and is self-reported by the code. It can be forged, and this browser-only demo cannot verify identity, prevent copying or replay, or enforce one-time use. Do not use it as an access or attendance security control.

The generator retains the brand, color, logo, style, and dot animation controls. The scanner should read the completed QR after the animation. Logo and customization choices stay in the current browser session.

Run the focused checks with `node tests/test_qr_generator.js`, `node tests/test_qr_dot_motion.js`, and `node tests/test_qr_scanner.js`. The bundled QR libraries retain their respective licenses in `vendor/qrcode-generator/LICENSE` and `vendor/jsqr/LICENSE`.
