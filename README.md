# Dynamic QR Code

A browser-only dynamic QR generator and web scanner. There is no backend, database, account, or attendance integration. QR generation and scanning happen on the device; scanned data is displayed locally and links are not opened automatically.

Open `index.html` to generate a code, and open `qr-scanner.html` on a camera-equipped device to scan it. Camera access requires permission and a secure context, such as HTTPS or localhost. For a local preview, run `python -m http.server 8000 --bind 127.0.0.1` in this directory, then visit `http://localhost:8000/`. To scan from another device, serve the files over HTTPS on an accessible host.

Codes refresh every four seconds and contain a random 256-bit value and an expiry timestamp. The scanner keeps looking when it encounters an expired or malformed dynamic code; it also displays ordinary QR codes. Expiry relies on the scanner's clock and is self-reported by the code. It can be forged, and this browser-only demo cannot verify identity, prevent copying or replay, or enforce one-time use. Do not use it as an access or attendance security control.

The generator includes a sample SVG center logo, with controls to remove it, restore it, or upload a PNG, JPEG, or WebP image. It offers four QR colors and 12 data-module styles: dots, rounded, square, diamond, extra rounded, horizontal capsule, vertical capsule, connected rounded, connected square, soft dots, leaf, and organic fluid. The three finder patterns can independently be set together to square, rounded, circle, or hybrid; square is the default. Data-module and finder choices are also used during dot animations. Timing and alignment patterns retain their square shapes. The scanner should read the completed QR after the animation. Stylized finders, logo, module shape, camera, and display conditions can affect reliability; test the chosen combination on the intended device. Logo and customization choices stay in the current browser session.

The **Border animation** section offers 30 effects grouped into classic, beam, liquid, aurora, and gradient styles. The classic effects follow the selected QR color; advanced effects use their own color palettes. Borders run independently of the four-second refresh and can be disabled with the border switch. On sufficiently large desktop screens, the QR preview stays visible while scrolling through the settings. Effects stay outside the QR's four-module white quiet zone; when reduced motion is requested, the moving light is hidden and a subtle static outline remains. The border is a visual cue and does not control camera focus or add security.

## Scanning and camera focus

The scanner requests a rear-facing camera when available and continuously attempts to decode video frames while the camera is running. If a dynamic code is expired or malformed, scanning continues for the next code. The camera stops after a successful scan or when the scanner page is hidden. The scanner currently relies on the camera and browser's default focus behavior; it does not explicitly request continuous autofocus or detect whether the image is blurry.

For a clearer camera image, display the QR at a useful size, use a dark foreground on a white background, and keep the white margin around it unobstructed. Hold the camera steady and move it slowly closer or farther until the code is sharp. A distance of about 15–20 cm can be a starting point, but the usable distance depends on the camera and displayed QR size. Avoid glare on the screen; a slight change in angle or room lighting may help. Wait through a refresh if the code is transitioning, and test again after changing the logo or module style.

## Design considerations (not implemented)

- **Continuous autofocus:** When the device and browser expose it, a future scanner could inspect the video track's capabilities and request continuous focus. Unsupported devices or a rejected request should continue with the camera's default behavior. Availability varies; a webpage cannot guarantee that a camera will focus. See [MDN's camera capabilities documentation](https://developer.mozilla.org/en-US/docs/Web/API/MediaStreamTrack/getCapabilities) and the [W3C image capture specification](https://w3c.github.io/mediacapture-image/).

## Checks

Run the focused checks with `node tests/test_qr_generator.js`, `node tests/test_qr_dot_motion.js`, and `node tests/test_qr_scanner.js`. The bundled QR libraries retain their respective licenses in `vendor/qrcode-generator/LICENSE` and `vendor/jsqr/LICENSE`.

## GitHub Pages

The `.github/workflows/pages.yml` workflow runs the focused checks and deploys the browser-only site after a push to `main`, or when started manually from the Actions tab. Set the repository's **Settings → Pages → Build and deployment → Source** to **GitHub Actions**. The Pages artifact contains the HTML, CSS, JavaScript, assets, and vendored libraries needed by the app. The scanner requires camera permission and HTTPS; GitHub Pages provides a secure origin.
