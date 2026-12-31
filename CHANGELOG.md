# Changelog

## 2.1.1

- Save, Share and Copy keep keyboard and TV remote focus during mask rotation. Each exports the QR code currently shown.

## 2.1.0

- Added free Reed, Petal and Prism styles to all 24 Create types. Plain remains the default. The styles use the selected ink and work offline.
- Create checks the final styled PNG, including any center logo, at full size and a smaller size before preview or export. If the decoded payload differs or a check fails, Create explains the switch to Plain and removes any unverified logo.

## 2.0.1

- Fixed QR colour swatches and border samples when the site allows styles only from its own origin.

## 2.0.0

- The Create page now groups 24 QR types under Contact, Social, Business and Basic. Phones keep Link, WhatsApp, Wi-Fi and More in the quick row alongside the selected type. Desktop shows the full picker beside the preview.
- Added Telegram, Instagram, Facebook, YouTube, TikTok and LinkedIn. Enter a handle or paste a link to check the destination before sharing.
- Added Xiaohongshu, Shopee, Lazada, Google Maps place and Google review. Xiaohongshu accepts share text. Maps also accepts an address or place name with an optional Place ID.
- Added neutral SVG icons and localized labels, hints and errors in English, Simplified Chinese and Malay.
- The new presets check HTTPS destinations on device, preserve copied query strings and clear the previous code on invalid input. They work offline once cached.
