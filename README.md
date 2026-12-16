# Dynamic QR Code

A browser-only dynamic QR generator, universal content generator, and web scanner. There is no backend, database, account, or attendance integration. QR generation and scanning happen on the device; scanned data is displayed locally and links are not opened automatically.

Open `index.html` to generate a code, and open `qr-scanner.html` on a camera-equipped device to scan it. Camera access requires permission and a secure context, such as HTTPS or localhost. For a local preview, run `python -m http.server 8000 --bind 127.0.0.1` in this directory, then visit `http://localhost:8000/`. To scan from another device, serve the files over HTTPS on an accessible host.

## Universal content

Open `universal-qr.html` for website URLs, plain text, numbers, JSON, XML, email, phone calls, SMS, WhatsApp, Wi-Fi, vCard contacts, GPS locations, and calendar events. Website URLs also cover ordinary links to media, social profiles, menus, and forms. Format construction follows [ZXing's barcode content conventions](https://github.com/zxing/zxing/wiki/Barcode-Contents) and [RFC 6068](https://datatracker.ietf.org/doc/html/rfc6068) for mailto links. The contact generator emits vCard 3.0; calendar events use [iCalendar](https://www.rfc-editor.org/info/rfc5545/) and convert the creator's local date and time to UTC. Support for a particular action depends on the scanning app and device; test on the intended reader.

These codes embed the supplied content directly and do not expire. The optional mask rotation only changes their appearance. Unicode content is encoded as UTF-8 with ECI assignment 26, as identified by [ZXing](https://github.com/zxing/zxing/blob/master/core/src/main/java/com/google/zxing/common/CharacterSetECI.java); reader support varies. Error correction and mask can be selected, and the completed QR can be downloaded as a PNG. To help keep codes usable on screen, inputs are limited to 600 UTF-8 bytes and generated symbols to version 15 (77 × 77 modules); some combinations reach that version limit sooner. Shorter content is more reliably scanned. XML document type declarations are not supported.

The app does not store form data in a backend or browser storage. A downloaded image remains on the device, and anyone who scans or obtains it can read the encoded content, including Wi-Fi passwords. Do not encode secrets you are not prepared to share. The bundled scanner reserves the `Q1:` prefix for dynamic-code validation, so use another reader for unrelated content beginning with that prefix. Payment processing, secure authentication, access control, and single-use tickets are not implemented; they require their own service or verification protocol.

On the dynamic generator page, codes refresh every four seconds and contain a random 256-bit value and an expiry timestamp. The scanner keeps looking when it encounters an expired or malformed dynamic code; it also displays ordinary QR codes. Expiry relies on the scanner's clock and is self-reported by the code. It can be forged, and this browser-only demo cannot verify identity, prevent copying or replay, or enforce one-time use. Do not use it as an access or attendance security control.

The generator includes a sample SVG center logo, with controls to remove it, restore it, or upload a PNG, JPEG, or WebP image. It offers four QR colors and 12 data-module styles: dots, rounded, square, diamond, extra rounded, horizontal capsule, vertical capsule, connected rounded, connected square, soft dots, leaf, and organic fluid. The three finder patterns can independently be set together to square, rounded, circle, or hybrid; square is the default. Data-module and finder choices are also used during dot animations. Timing and alignment patterns retain their square shapes. The scanner should read the completed QR after the animation. Stylized finders, logo, module shape, camera, and display conditions can affect reliability; test the chosen combination on the intended device. Logo and customization choices stay in the current browser session.

The **QR mask pattern** control supports automatic mask selection (the default), a fixed mask from 0 to 7, cycling when a new code is generated, or rotating within a code's lifetime. In the latter mode, when enough validity time remains, the completed QR is replaced with the next mask about two seconds after generation or activation, while the encoded data and expiry remain unchanged; the regular four-second token refresh continues independently. Rotation is skipped when the page is hidden or too close to expiry. **Next mask** re-encodes the current data with the next mask and selects it as fixed; it does not extend the token's expiry. Changing a mask changes the pattern, not the underlying data, and is not encryption or replay protection. A forced mask may be less readable than the automatic choice. The current payload uses alphanumeric encoding, version 5, and error correction level H. The vendored QR generator includes local extensions for mask selection and UTF-8 ECI; its existing automatic behavior and MIT license are retained.

The **Border animation** section offers 30 effects grouped into classic, beam, liquid, aurora, and gradient styles. The classic effects follow the selected QR color; advanced effects use their own color palettes. Borders run independently of the four-second refresh and can be disabled with the border switch. On sufficiently large desktop screens, the QR preview stays visible while scrolling through the settings. Effects stay outside the QR's four-module white quiet zone; when reduced motion is requested, the moving light is hidden and a subtle static outline remains. The border is a visual cue and does not control camera focus or add security.

## Install and offline use (PWA)

The three app pages can be installed to a home screen (`manifest.webmanifest`, standalone display, 192/512 and maskable PNG icons in `assets/icons/`). A project-scoped service worker (`sw.js`) precaches the app shell, so generating and scanning work without a connection after the first online visit; an uncached page shows `offline.html`. The service worker needs HTTPS or localhost.

A new version never replaces the running one silently: the footer shows the version and a **Check updates** button, and an **Update now** button appears when a new version is waiting. To release, bump `APP_VERSION` in `version.js` (it names the cache and is the only place the version lives). If you add a file the app needs, add it to `PRECACHE` in `sw.js` and to the copy step in `.github/workflows/pages.yml`; `node tests/test_pwa.js` checks both. Regenerate the icons with `node tools/make-icons.js`.

The viewport is locked at scale 1 (no pinch or double-tap zoom) like a native app. This fails WCAG 1.4.4 for low-vision users; controls are at least 44px high to compensate. Real iOS pinch behaviour is unverified here, as it was only checked in desktop Chrome.

## Scanning and camera focus

The scanner requests a rear-facing camera when available. It checks the center guide first, then the full visible preview if the guide yields no code. Both the web scanner and the Rust demo exclude video areas cropped out of the preview. If the web scanner reads an expired or malformed dynamic code, it keeps scanning. The camera stops after a result is displayed or when the page is hidden. Focus uses the camera and browser defaults.

The web scanner and the Rust demo share the [QR text decoder](qr-text.js) and its [supported character encodings](rust-demo/CONTRACT.md#scanning). The web scanner follows ECI changes in segment order. When byte data lacks an encoding declaration, a valid UTF-8 interpretation is labeled unverified. Binary data, unsupported encodings and undecodable text are shown as hexadecimal bytes with an explanation. The [Unicode mapping license](rust-demo/vendor/unicode/LICENSE) accompanies the shared tables.

For a clearer camera image, display the QR at a useful size, use a dark foreground on a white background, and keep the white margin around it unobstructed. Hold the camera steady and move it slowly closer or farther until the code is sharp. A distance of about 15–20 cm can be a starting point, but the usable distance depends on the camera and displayed QR size. Avoid glare on the screen; a slight change in angle or room lighting may help. Wait through a refresh if the code is transitioning, and test again after changing the logo or module style.

## Design considerations (not implemented)

- **Continuous autofocus:** When the device and browser expose it, a future scanner could inspect the video track's capabilities and request continuous focus. Unsupported devices or a rejected request should continue with the camera's default behavior. Availability varies; a webpage cannot guarantee that a camera will focus. See [MDN's camera capabilities documentation](https://developer.mozilla.org/en-US/docs/Web/API/MediaStreamTrack/getCapabilities) and the [W3C image capture specification](https://w3c.github.io/mediacapture-image/).

## Checks

Run the focused checks with `node tests/test_qr_generator.js`, `node tests/test_qr_mask_rotation.js`, `node tests/test_universal_qr.js`, `node tests/test_qr_dot_motion.js`, and `node tests/test_qr_scanner.js`, and `node tests/test_pwa.js`. The bundled QR libraries retain their respective licenses in `vendor/qrcode-generator/LICENSE` and `vendor/jsqr/LICENSE`.

## Rust/WASM local demo

The experimental [Rust QR demo](rust-demo/) generates and scans text on the device. It is separate from the existing JavaScript app and is not included in the GitHub Pages deployment. Its worker starts loading the WASM engine when the page opens; if loading fails, the next operation retries. It encodes UTF-8 with ECI 26. Scanning preserves ordered supported-mode segments and ECI assignments, interprets a limited set of encodings, and labels any UTF-8 guess as unverified. The [scan result contract](rust-demo/CONTRACT.md) explains these limits and the unsupported-mode warning. It is not an authentication or dynamic-token scanner.

Install Rust with rustup and the appropriate native linker for your platform. From the `rust-demo` directory, run `cargo build --locked --release --target wasm32-unknown-unknown`. The directory's `rust-toolchain.toml` selects the toolchain and WASM target. From the repository root, run `python -m http.server 8000 --bind 127.0.0.1`, then open `http://localhost:8000/rust-demo/`. Camera permission requires localhost or HTTPS. After building, run `node tests/test_rust_qr_demo.js`, `node tests/test_rust_qr_worker.js`, `node tests/test_rust_qr_modes.js`, `node tests/test_rust_qr_mode_ui.js`, `node tests/test_rust_qr_charsets.js`, `node tests/test_rust_qr_single_byte_tables.js`, and `node tests/test_rust_qr_retry.js` to check interoperability, worker lifecycle, mode classification, the warning policy, character sets, and fallback behavior.

The build output is generated under `rust-demo/target` and is not tracked. After updating local source files, hard-refresh an already-open demo to pick up the latest HTML and scripts. The exact dependencies are recorded in `rust-demo/Cargo.lock`. The demo uses a [locally patched copy of quircs](rust-demo/vendor/quircs/LOCAL-CHANGES.md); review its license and all dependency licenses before distribution.

An independent [ECI segment corpus](tests/fixtures/ECI-CORPUS.md) checks candidate decoders against fixed matrices and explicit expected segments. Run `node tests/check_eci_candidate.js tests/adapters/current_eci.js` after building the demo. [Synthetic image condition checks](tests/fixtures/IMAGE-CONDITIONS.md) measure rotation, lighting and occlusion. Passing these checks does not establish full standards conformance or real camera reliability.

## Rust engine roadmap

The proposed Universal Cross-platform Rust QR Engine V1.1 is documented in [task.md](task.md). It covers generation and reading through a shared Rust core and platform-specific adapters. The local demo is an unqualified experiment, not an implementation or release of the full roadmap.

## GitHub Pages

The `.github/workflows/pages.yml` workflow runs the focused checks and deploys the browser-only site after a push to `main`, or when started manually from the Actions tab. Set the repository's **Settings → Pages → Build and deployment → Source** to **GitHub Actions**. The Pages artifact contains the HTML, CSS, JavaScript, assets, and vendored libraries needed by the app. The scanner requires camera permission and HTTPS; GitHub Pages provides a secure origin.
