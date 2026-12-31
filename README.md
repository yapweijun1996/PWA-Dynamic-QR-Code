# QR Studio

[Changelog](CHANGELOG.md)

A browser-only static QR generator, dynamic QR generator, and web scanner. There is no backend, database, account, or attendance integration. QR generation and scanning happen on the device; scanned data is displayed locally and links are not opened automatically.

Open `index.html` to create a static QR code, `dynamic.html` to create a code that refreshes every four seconds, or `qr-scanner.html` to scan with a camera-equipped device. Camera access requires permission and a secure context, such as HTTPS or localhost. For a local preview, run `python -m http.server 8000 --bind 127.0.0.1` in this directory, then visit `http://localhost:8000/`. To scan from another device, serve the files over HTTPS on an accessible host.

## Optional hosted package

For the Pomelo application host only, run `node pomelo/package.mjs NEW_OUTPUT_DIRECTORY` with Node 24. This packages the same static site and adds **Editable link** to Create. It uses the existing browser session and same-origin `/api/qr/links`. Only destinations submitted through this dialog are sent for storage and AI screening. Refresh to check publication, select an active link and choose **Show QR** to style the fixed short URL. Test the redirect before printing. The daily UTC counts include bots and repeat visits.

The standalone Pages build still uses `sh tools/package-site.sh NEW_OUTPUT_DIRECTORY`. It has no account UI or API dependency. The `pomelo/` folder can be omitted entirely.

## Static QR codes

The preview updates as you type. On phones, the quick row keeps **Link**, **WhatsApp**, **Wi-Fi** and **More** within reach. When you choose another type, it appears beside **More**. Open **More** to see all 24 types, or use the grouped grid on desktop. Bare hostnames need a domain suffix, a port or localhost. Use a full HTTP(S) address for a single-label intranet host. **Clear** resets both content and style.

Open **Style** to choose Plain (default), Reed, Petal or Prism and change color, PNG dimensions (512, 1024 or 2048 pixels), logo, error correction or mask. A logo requires high error correction and can reduce readability. Test the result before sharing. **Save** downloads the PNG. **Share** and **Copy** use native image APIs when available, with the image menu as a fallback.

Art is drawn locally. Before showing or sharing a styled code, Create reads the final PNG in a worker and compares the decoded bytes with the encoded payload. The scanner engine checks the image at up to 640 px (its frame limit) and at 236 px (384 px for dense grids). For larger images the bundled jsQR decoder also checks the original 1024 or 2048 px PNG. If a check fails, Create switches to Plain and removes any unverified logo. Test printed codes with the intended devices.

| Picker group | QR types |
| --- | --- |
| Contact | WhatsApp, Call, SMS, Email, Contact card, Telegram |
| Social | Instagram, Facebook, YouTube, TikTok, LinkedIn, Xiaohongshu |
| Business | Shopee, Lazada, Maps place, Google review, Location, Event |
| Basic | Link, Text, Wi-Fi, Number, JSON, XML |

### Sharing a profile, shop or place

- For Telegram, Instagram, Facebook, YouTube or TikTok, enter a username with or without `@`, or paste the full HTTPS link. Telegram can include a draft message. YouTube and TikTok also accept video links.
- For LinkedIn, enter the last part of your public URL and choose a personal or company page, or paste the full profile or company link.
- On a Xiaohongshu profile or post, choose **Share → Copy link**. You can paste the whole share message. Studio extracts the HTTPS URL.
- On a Shopee or Lazada shop or product page, choose **Share → Copy link**. Use a Malaysia or Singapore storefront link or a supported short link.
- **Maps place** accepts a Google Maps link or a place name or address. Add a Place ID to narrow the search. **Location** still takes latitude and longitude for a GPS pin.
- For **Google review**, copy the link from **Get more reviews** in the Google Business Profile for the correct branch. Studio also accepts a [Places API review link](https://developers.google.com/maps/documentation/places/web-service/maps-links).

Check the address below the field before sharing. The presets check HTTPS hosts and destination formats locally, reject embedded credentials and preserve copied query strings. Invalid input clears the code and disables export. Studio does not follow redirects or check whether a profile, product or place exists. Test short links and review destinations with the intended reader.

### Formats and limits

Format construction follows [ZXing's barcode content conventions](https://github.com/zxing/zxing/wiki/Barcode-Contents) and [RFC 6068](https://datatracker.ietf.org/doc/html/rfc6068) for mailto links. The contact generator emits vCard 3.0; calendar events use [iCalendar](https://www.rfc-editor.org/info/rfc5545/) and convert the creator's local date and time to UTC. Support for a particular action depends on the scanning app and device; test on the intended reader.

These codes embed the supplied content directly and do not expire. The optional mask rotation only changes their appearance. Unicode content is encoded as UTF-8 with ECI assignment 26, as identified by [ZXing](https://github.com/zxing/zxing/blob/master/core/src/main/java/com/google/zxing/common/CharacterSetECI.java); reader support varies. Error correction and mask can be selected, and the completed QR can be downloaded as a PNG. To help keep codes usable on screen, inputs are limited to 600 UTF-8 bytes and generated symbols to version 15 (77 × 77 modules); some combinations reach that version limit sooner. Shorter content is more reliably scanned. XML document type declarations are not supported.

The app does not store form data in a backend or browser storage. A downloaded image remains on the device, and anyone who scans or obtains it can read the encoded content, including Wi-Fi passwords. Do not encode secrets you are not prepared to share. The bundled scanner reserves the `Q1:` prefix for dynamic-code validation, so use another reader for unrelated content beginning with that prefix. Payment processing, secure authentication, access control, and single-use tickets are not implemented; they require their own service or verification protocol. See [Privacy](privacy.html) for details on how the app handles data.

## Dynamic QR codes

Codes on `dynamic.html` refresh every four seconds and contain a random 256-bit value and an expiry timestamp. The scanner keeps looking when it encounters an expired or malformed dynamic code; it also displays ordinary QR codes. Expiry relies on the scanner's clock and is self-reported by the code. It can be forged, and this browser-only demo cannot verify identity, prevent copying or replay, or enforce one-time use. Do not use it as an access or attendance security control.

The generator includes a sample SVG center logo, with controls to remove it, restore it, or upload a PNG, JPEG, or WebP image. It offers four QR colors and 12 data-module styles: dots, rounded, square, diamond, extra rounded, horizontal capsule, vertical capsule, connected rounded, connected square, soft dots, leaf, and organic fluid. The three finder patterns can independently be set together to square, rounded, circle, or hybrid; square is the default. Data-module and finder choices are also used during dot animations. Timing and alignment patterns retain their square shapes. The scanner should read the completed QR after the animation. Stylized finders, logo, module shape, camera, and display conditions can affect reliability; test the chosen combination on the intended device. Logo and customization choices stay in the current browser session.

The **QR mask pattern** control supports automatic mask selection (the default), a fixed mask from 0 to 7, cycling when a new code is generated, or rotating within a code's lifetime. In the latter mode, when enough validity time remains, the completed QR is replaced with the next mask about two seconds after generation or activation, while the encoded data and expiry remain unchanged; the regular four-second token refresh continues independently. Rotation is skipped when the page is hidden or too close to expiry. **Next mask** re-encodes the current data with the next mask and selects it as fixed; it does not extend the token's expiry. Changing a mask changes the pattern, not the underlying data, and is not encryption or replay protection. A forced mask may be less readable than the automatic choice. The current payload uses alphanumeric encoding, version 5, and error correction level H. Both generator pages encode with the shared Pomelo `qr-engine` WebAssembly module (`rust-demo/qr_engine.wasm`, see `rust-demo/PROVENANCE.md`), which fixes the level, mask and version and reports the mask it used; the page loads that 330 KB file before it draws the first code and keeps working offline once cached. The 11 link presets in `link-presets.js` pass their validated URLs through the engine’s text mode so the query stays intact. The module builds the original static payloads (website, text, number, JSON, XML, email, phone, SMS, WhatsApp, Wi-Fi, contact, location, event) and the dynamic `Q1:` code, and the scanner worker asks it whether a decoded text is a valid, expired or malformed dynamic code; only what depends on the platform (web address normalisation, XML checking, local event times, the clock and random bytes) is resolved by `rust-demo/payload-request.js`, which comes with the engine. Coordinates accept up to 15 significant digits. The vendored `qrcode-generator` is no longer shipped; it stays in `vendor/` as the independent encoder the tests compare against.

The **Border animation** section offers 30 effects grouped into classic, beam, liquid, aurora, and gradient styles. The classic effects follow the selected QR color; advanced effects use their own color palettes. Borders run independently of the four-second refresh and can be disabled with the border switch. On sufficiently large desktop screens, the QR preview stays visible while scrolling through the settings. Effects stay outside the QR's four-module white quiet zone; when reduced motion is requested, the moving light is hidden and a subtle static outline remains. The border is a visual cue and does not control camera focus or add security.

## Install and offline use (PWA)

The three app pages can be installed to a home screen (`manifest.webmanifest`, standalone display, 192/512 and maskable PNG icons in `assets/icons/`). A project-scoped service worker (`sw.js`) precaches the app shell, so generating and scanning work without a connection after the first online visit; an uncached page shows `offline.html`. The service worker needs HTTPS or localhost. Old `universal-qr.html` links redirect to the home page and keep their query and fragment. The interface follows your system light or dark appearance.

Open **Settings** in the header to choose English, Simplified Chinese, or Malay. QR Studio remembers your choice in this browser and uses the browser's preferred languages by default. Use `?lang=en`, `?lang=zh`, or `?lang=ms` to override the saved choice for a visit.

**Settings** shows the version and a **Check updates** button. The app also checks on load and when the tab becomes visible again, with at least a minute between automatic checks in the same tab. A ready update applies automatically and reloads the page once. Each tab keeps its current page while it has a draft, changed settings, a generated static QR, a custom or removed logo, an open camera, or a scan result. Clear or restore the work to its defaults, or navigate away, to move to the new release. The first install keeps the current page open.

The active worker serves precached pages and assets from the same release. Bump `APP_VERSION` in `version.js` on every release to give the worker a new cache. Use fresh query strings for changed assets in the page and precache URLs. Add new app assets to `PRECACHE` in `sw.js` and to `tools/package-site.sh`. Run `node tests/test_pwa.js` to check that the precached files are published. Regenerate the icons with `node tools/make-icons.js`.

The viewport is locked at scale 1 (no pinch or double-tap zoom) like a native app. This fails WCAG 1.4.4 for low-vision users; controls are at least 44px high to compensate. Real iOS pinch behaviour is unverified here, as it was only checked in desktop Chrome.

## Scanning and camera focus

The scanner requests a rear-facing camera when available. It checks the center guide first, then the full visible preview if the guide yields no code. Both the web scanner and the Rust demo exclude video areas cropped out of the preview. If the web scanner reads an expired or malformed dynamic code, it keeps scanning. The camera stops after a result is displayed or when the page is hidden. Focus uses the camera and browser defaults.

The web scanner decodes in the shared QR engine worker (`rust-demo/worker.js` with `rust-demo/qr_engine.wasm`, see [PROVENANCE](rust-demo/PROVENANCE.md)), the same engine as the Rust demo, and shows the text by its [supported character encodings](https://github.com/yapweijun1996/Pomelo-Stem-Rust/blob/main/engines/document-media/qr-engine/CONTRACT.md#scanning) The engine itself retries a frame once with inverted brightness, so light-on-dark codes still read. The scanner follows ECI changes in segment order. When byte data lacks an encoding declaration, a valid UTF-8 interpretation is labeled unverified. Binary data, unsupported encodings and undecodable text are shown as hexadecimal bytes with an explanation. The [Unicode mapping license](rust-demo/vendor/unicode/LICENSE) accompanies the mapping data compiled into the engine. Measured against the previous jsQR decoder on synthetic images, the engine reads more low-contrast frames but fewer frames with a 12-module cover (see [IMAGE-CONDITIONS](tests/fixtures/IMAGE-CONDITIONS.md)); real camera reliability has not been measured.

For a clearer camera image, display the QR at a useful size, use a dark foreground on a white background, and keep the white margin around it unobstructed. Hold the camera steady and move it slowly closer or farther until the code is sharp. A distance of about 15–20 cm can be a starting point, but the usable distance depends on the camera and displayed QR size. Avoid glare on the screen; a slight change in angle or room lighting may help. Wait through a refresh if the code is transitioning, and test again after changing the logo or module style.

## Design considerations (not implemented)

- **Continuous autofocus:** When the device and browser expose it, a future scanner could inspect the video track's capabilities and request continuous focus. Unsupported devices or a rejected request should continue with the camera's default behavior. Availability varies; a webpage cannot guarantee that a camera will focus. See [MDN's camera capabilities documentation](https://developer.mozilla.org/en-US/docs/Web/API/MediaStreamTrack/getCapabilities) and the [W3C image capture specification](https://w3c.github.io/mediacapture-image/).

## Checks

For browser regression checks, serve the repository locally and open `tests/studio.html`. It decodes all 24 live previews, tests the art styles, logos and fallback, and checks the picker order, validation, destination previews and phone layout. Run the full Node suite with `for test in tests/test_*.js; do node "$test" || exit 1; done`. Run the focused checks with `node tests/test_qr_generator.js`, `node tests/test_qr_mask_rotation.js`, `node tests/test_universal_qr.js`, `node tests/test_qr_dot_motion.js`, `node tests/test_qr_scanner.js`, `node tests/test_pwa.js`, and `node tests/test_i18n.js`. The bundled jsQR decoder and test-only QR generator retain their respective licenses in `vendor/qrcode-generator/LICENSE` and `vendor/jsqr/LICENSE`; the licences of the code compiled into the WASM are listed in `rust-demo/PROVENANCE.md`.

### Check a PWA upgrade in local Chrome

1. Extract the previous release with `git archive origin/main | tar -x -C "$old_dir"`. Serve it on localhost and open it in Chrome. Wait for its service worker to control the page.
2. Serve a copy of the current files at the same localhost address and path. On a clean 1.5.0 tab, use **Check updates** and confirm the page reloads once with version 1.6.0 in Settings.
3. Simulate the next release by changing only `APP_VERSION` in `version.js` in another temporary copy, for example to `1.6.1`. Open a second tab on 1.6.0, enter a draft, and switch the server to the bumped copy.
4. Return to the clean tab after its one-minute check interval. It should update and reload once. Verify the draft tab keeps its contents and its old page version. Select **Clear** in that tab and confirm it reloads once into the new version.

## Rust/WASM local demo

The experimental [QR demo](rust-demo/) generates and scans text on the device. It is separate from the existing JavaScript app and is not included in the GitHub Pages deployment. Its engine is `rust-demo/qr_engine.wasm`, built from the `qr-engine` crate in [Pomelo-Stem-Rust](https://github.com/yapweijun1996/Pomelo-Stem-Rust/blob/main/engines/document-media/qr-engine); the Rust source, the patched quircs decoder, the contract and the unsupported-mode design now live there, and [rust-demo/PROVENANCE.md](rust-demo/PROVENANCE.md) records the commit, hash and how to refresh the file. The engine encodes UTF-8 with ECI 26, preserves ordered segments and ECI assignments, interprets the supported character sets itself (contract version 11), and labels any UTF-8 guess as unverified. The [contract](https://github.com/yapweijun1996/Pomelo-Stem-Rust/blob/main/engines/document-media/qr-engine/CONTRACT.md) explains these limits and the unsupported-mode warning. The demo's worker starts loading the engine when the page opens; if loading fails, the next operation retries. It is not an authentication or dynamic-token scanner.

No Rust toolchain is needed to run the demo. From the repository root, run `python -m http.server 8000 --bind 127.0.0.1`, then open `http://localhost:8000/rust-demo/`. Camera permission requires localhost or HTTPS. Run `node tests/test_rust_qr_demo.js`, `node tests/test_rust_qr_worker.js`, `node tests/test_rust_qr_modes.js`, `node tests/test_rust_qr_mode_ui.js`, `node tests/test_rust_qr_charsets.js`, and `node tests/test_rust_qr_retry.js` to check interoperability, worker lifecycle, mode classification, the warning policy, character sets, and fallback behavior. After replacing the WASM or editing local scripts, hard-refresh an already-open demo.

Pomelo's engine follows the WHATWG Encoding Standard; Node's ICU-based `TextDecoder` differs on a few edge bytes of Shift_JIS, Big5 and EUC-KR (see its contract), and browsers follow the standard. `vendor/jsqr` stays in the repository only as an independent oracle for the tests and is not deployed.

An independent [ECI segment corpus](tests/fixtures/ECI-CORPUS.md) checks candidate decoders against fixed matrices and explicit expected segments. Run `node tests/check_eci_candidate.js tests/adapters/current_eci.js` to check the demo's engine. [Synthetic image condition checks](tests/fixtures/IMAGE-CONDITIONS.md) measure rotation, lighting and occlusion. Passing these checks does not establish full standards conformance or real camera reliability.

## Rust engine roadmap

The proposed Universal Cross-platform Rust QR Engine V1.1 is documented in [task.md](task.md). It covers generation and reading through a shared Rust core and platform-specific adapters. The `qr-engine` demo is an unqualified experiment, not an implementation or release of the full roadmap.

## Hosting

GitHub Pages and the Cloud Run container package the same runtime files and license notice through `sh tools/package-site.sh _site`. The output directory must be new.

**GitHub Pages** runs the focused checks and deploys after a push to `main` or a manual run from the Actions tab. Set **Settings → Pages → Build and deployment → Source** to **GitHub Actions**.

**Cloud Run** uses the Linux amd64 image on port 8080. Build and preview it locally with Docker, then deploy the image from your registry as a Cloud Run service using port 8080. Cloud Run provides HTTPS for the service worker and camera.

```sh
docker build --platform linux/amd64 -t qr-pwa .
docker run --rm --platform linux/amd64 -p 127.0.0.1:8080:8080 qr-pwa
```
