# Universal Cross-platform Rust QR Engine V1.1

Status: **planned, design candidate**. An experimental local Rust/WASM text QR demo page exists in `rust-demo`, using an engine built from the `qr-engine` crate in Pomelo-Stem-Rust; it does not implement or qualify this full design, native bindings, or a cross-platform release. Keep the current browser-only JavaScript generator and scanner working while the new engine is evaluated. Nothing in this roadmap activates a security, attendance, payment, or deployment policy.

## Source and scope

This plan references the KB-MCP *Universal Rust WASM QR Code Engine V1.0* item `fef7d0c7-70bd-44f3-8632-8ad0fd6a9dcf:57e1898c-9cd7-48b7-9791-be90e172956c` and the existing *Universal Cross-platform Rust QR Engine V1.1* addendum `fef7d0c7-70bd-44f3-8632-8ad0fd6a9dcf:edfe8a8d-b9f6-4705-89b8-66abaf059ba9`. Both are draft-disabled design candidates: runtime not run, independent QA pending, release on hold. V1.1 builds on V1.0; its historical source-version and parent lineage still need reconciliation before qualification. The KB documents remain the detailed design references; this file is the project roadmap.

The goal is a reusable QR Model 2 engine for **generation and reading**. Start with Web/WASM integration, then qualify native platforms individually. A cross-platform design is not evidence that every platform, decoder, template, or feature works today.

## Current baseline

- The existing site generates dynamic browser-only codes and 13 universal content types, and reads QR codes using the browser camera. The JavaScript implementation is separate from the proposed Rust engine.
- Universal content is static; changing its QR mask changes the symbol, not the content. Dynamic demo codes contain browser-generated values and expiry timestamps; without an authoritative service they do not prevent forgery, replay, or copying.
- The scanner reserves the `Q1:` prefix for its dynamic-code format. Decide and test compatibility before migrating arbitrary static content to a new scanner.
- The V1.0 catalog describes 100 proposed application templates in 17 categories, not 100 distinct QR protocols and not 100 implemented or automatically recognizable formats. Define each schema, serializer, compatibility claim, and fixture before advertising support.

## Proposed ownership

- **Portable core:** typed input, validation, payload bytes and serialization, QR encoding, decoding, and explicit errors. Keep DOM, camera, filesystem, network, clocks, and platform credentials outside the core.
- **Image and scanner boundary:** the host supplies bounded image buffers with dimensions, stride, orientation, and format. The engine detects and decodes where supported, preserves raw bytes, and reports available metadata and encoding uncertainty. The host owns camera permissions, lifecycle, frame throttling, and cleanup.
- **Adapters:** Web/WASM with a worker is the first target; native desktop, iOS, Android, server, and embedded profiles are later candidates. Each adapter reports supported and unsupported features and owns its platform resources. Embedded targets may have a smaller feature set.
- **Presentation:** the application owns module styles, logo, border effects, and motion. Preserve functional patterns, sufficient contrast, a four-module quiet zone, and complete matrix replacement. Qualify styled symbols independently and provide a square fallback.
- **Authority:** parsing does not open links or execute actions. Authentication, token issuance, expiry, revocation, one-time redemption, attendance, and payment decisions belong to their respective trusted services, not the QR engine.

## Work plan

- [ ] **Resolve design and baseline.** Reconcile the V1.0 parent and version lineage; inventory current JavaScript behavior and compatibility requirements. Define initial platforms, supported operations, bounds, and acceptance evidence. Preserve the existing application until replacement is proven.
- [ ] **Define contracts and fixtures.** Version the registry and SDK separately. Specify raw bytes, Unicode/ECI, binary data, metadata, errors, input limits, and capability reporting. Define known payload templates incrementally; reject unknown versions and invalid or oversized input. Keep shared contract data authoritative.
- [ ] **Evaluate dependencies.** Compare candidate Rust encoders and decoders against actual features, WASM and native builds, independent interoperability, size, maintenance, and exact resolved licenses. Pin the selected toolchain and dependencies; no candidate is approved merely because it appears in a draft.
- [ ] **Implement portable generation.** Build and validate payload bytes, encode Model 2 with automatic or explicit version, error correction L/M/Q/H, and mask 0–7 or automatic selection. Return an immutable matrix and actual metadata; fail clearly when a requested version lacks capacity.
- [ ] **Implement reading.** Decode bounded images and, where supported, matrices; return raw bytes and only metadata the decoder actually knows. Handle malformed, ambiguous, multiple, and unsupported inputs explicitly. Parsing untrusted results must not execute them.
- [ ] **Integrate Web/WASM.** Add a versioned bridge and worker with bounded frames, backpressure, cancellation and stale-result handling. Keep camera permissions and lifecycle in the browser. Preserve the current UX, scanner behavior, accessibility, and four-second demo behavior where applicable.
- [ ] **Qualify native profiles individually.** Design explicit ABI and buffer ownership, error and lifetime contracts; test platform bindings and teardown. Define device, OS, architecture, feature, and resource limits per artifact before claiming support. Treat embedded memory and hardware as separate constraints.
- [ ] **Qualify release artifacts.** Record exact dependency and asset licenses, notices, SBOM, artifact checksums, supported targets, and relevant distribution requirements. Verify offline behavior, performance, privacy, and platform policies for the specific release. No commercial or store approval is implied.

## Acceptance evidence

Before replacing the JavaScript baseline or claiming a target is supported, demonstrate:

1. Golden payload bytes and independently decoded symbols for supported masks, error-correction levels, versions, encoding modes, Unicode/ECI and binary payloads; verify errors for invalid and over-capacity inputs. Do not rely only on the engine decoding its own output.
2. Representative camera and image tests with real devices, different sizes, lighting, glare, angles and rotation; separately test styles, logos, quiet zone and animation. Real-device results cannot be inferred from synthetic tests.
3. Bounded memory and frame processing, cancellation and cleanup, permission denial, malformed images, and no unintended storage, upload, or automatic execution of scanned data.
4. Equivalent payload semantics across each claimed native and WASM profile, plus FFI ownership, error handling and lifecycle tests where applicable. Document differences in capabilities rather than promising parity.
5. Offline restart and coherent application/engine versions where offline operation is claimed; verified platform-specific performance and artifact/license evidence. The design's proposed performance numbers are targets requiring measured workloads, not guarantees.

The V1.0 G01–G10 and V1.1 G11–G17 gates remain **NOT_RUN** for this proposed engine. Their blockers include lineage, exact template schemas, dependency and license qualification, independent fixtures, target/device coverage, security authority, embedded resources, distribution, and performance evidence.

## Session reflection

- **Scan reliability comes first.** A QR can be detected but fail to decode; visual styling, center logos, module geometry, scale, and camera conditions must be tested with independent readers and physical devices. Error-correction percentages are not a license to cover the same percentage of the image.
- **Motion and valid content are separate.** Border effects should stay outside the quiet zone; a refresh must ultimately present a complete valid matrix. Animation does not improve camera autofocus, add security, or prove a code can be scanned during its transition.
- **Mask rotation is presentation, not security.** It changes the QR pattern without changing its payload. A browser-generated expiry is not trusted single-use validation; an authoritative service must enforce the relevant business rules.
- **Universal means precise contracts.** Many named uses are ordinary URLs or shared URI formats. A scanner cannot reliably infer a business purpose from a generic URL, and Unicode or binary data requires byte-level interoperability tests.
- **Cross-platform is an evidence claim.** A shared Rust core is a useful design direction, but adapters, device limits, decoder support, licenses, and release artifacts must be verified per target. Current browser tests do not establish Rust/WASM or native support.
