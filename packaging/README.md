# DADDA 5 release preparation (v0.8.0)

**Not a vehicle installation approval.** The current main branch contains app source and tests; it is not a complete MGU Store repository. The `dadda5-source-candidate-NOT-INSTALLABLE` workflow artifact is a prepared repository tree, not an installable package or a public Store listing.

- Pinned kit: https://github.com/cauliflowermossgrape/idrive7-apps/tree/c54e9009ea4962d6dc0abc8b695da93594d66a8a
- Store publishing rules: https://github.com/robertnisipeanu/mgu-store/blob/5b367ff8b33caca82a00715eb9af537aa19e228d/docs/PUBLISHING.md#3-repo-tree
- Official Store description: source builds can use the head unit's own stock SDK donor, so no SDK is redistributed.
- The source candidate declares ID7 only, requires an existing renderer capability, disables build network, and contains the pinned builder, localization, platform and runtime files. The bundled watch implementation has one reproducible, reviewed availability-observer amendment; the diagnostic guard and transport remain byte-identical to the pin. It excludes the proprietary SDK and renderer binaries. The included LICENSE applies to the bundled upstream kit; no new license is assigned to the DADDA 5 application. The Store's existing compatible renderer is not assumed; verify on the actual unit.
- Offline Canvas frames use synthetic inputs only. An isolated structural package smoke test uses a deliberately nonfunctional SDK placeholder; its archives are deleted, never uploaded. These tests do not exercise BMW's real SDK, real SOME/IP catalog, on-unit install, GPU renderer, or uninstall. The upstream kit also includes stock app-platform permissions; the DADDA 5 telemetry fields are read/subscribe only and the application invokes no vehicle writes.
- No background diagnostic scans, writes, reset commands, firmware changes, autostart, or vehicle data upload.

## Garage data handoff

The signed-in Garage importer accepts schemaVersion 1, source "DADDA 5 Garage", mode "vehicle", batchId, observedAt and odometer (mi/km).

The Garage button opens a local export screen. A current exact zero-speed sample (maximum 8 seconds old) and explicit Park selector from at least one supported source (maximum 20 seconds old) are required; any fresh conflicting, invalid or ambiguous selector blocks the flow. Actual availability notifications for speed, selector and odometer providers must have been observed; cached availability alone cannot authorize a QR. A reported disconnect invalidates cached readings and pending review even when the provider returns between refreshes. If the binding cannot provide those notifications, the QR stays locked. Both selector fields are subscribe-only according to the pinned upstream manifest; if a stable parked signal is not refreshed, the page deliberately locks rather than guessing or reading an undocumented getter. Real vehicle state and signal rates are not yet verified.

1. With the vehicle safely parked, open Garage and choose Review mileage. Confirm the original kilometers and rounded miles against the actual car.
2. Choose Show QR separately. The code contains the reviewed odometer, UTC observation timestamp (at most 30 seconds old at display), and unique batch ID. It is local plain text, not an internet URL, authentication token, or automatically uploaded record.
3. When stationary, use a QR reader that can copy plain text. Paste the decoded JSON into the signed-in ChatGPT conversation and explicitly authorize importing that **real** vehicle batch into DADDA 5 Garage. Check the Garage receipt and retain the same batch ID for a retry. iPhone scanner behavior and the real import have not been tested.
4. Cancel before leaving the screen. A reported movement, non-P/ambiguous selector, changed or invalid odometer, expired data, reported disconnect, focus/visibility loss, or Stop all revokes the staged batch. The next display update removes the QR; actual HMI latency and availability notification behavior need real-unit testing. The code is not cryptographically signed and cannot authenticate readings by itself; the owner must only approve a known genuine reading.

Test QR images are deliberately encoded with mode "preview" (the real importer requires "vehicle") and visibly marked as simulated. No test data is uploaded. No absent faults are inferred to be cleared. The real odometer handoff does not include faults.

## Offline fault collection (v0.7.0)

The Faults page intentionally shows **LIVE SCAN NOT ENABLED**. No native diagnostic requests, including fault-memory reads, are issued. The [pinned read-only runtime](https://github.com/cauliflowermossgrape/idrive7-apps/blob/c54e9009ea4962d6dc0abc8b695da93594d66a8a/kit/runtime/readonly-diag.js) does not allow UDS fault-memory service 0x19. The app does not bypass that restriction or request additional diagnostic permissions.

The separate offline collector accepts only complete, reassembled UDS ReportDTCByStatusMask response fixtures, with explicit TEST module identities. It checks the response and supported status mask, DTC record length and byte values, duplicate codes within a module, reply identity and scan age. It counts answered, invalid, and missing fixture modules individually and preserves the same fault code reported by different modules. A negative, pending-response, duplicate or incomplete module reply cannot be used as evidence of full coverage.

The conservative Garage status mapping is based on [UDS DTC status bits](https://uds.readthedocs.io/en/latest/pages/knowledge_base/dtc.html): Active means the supported last-test-failed bit is set, not proof of a fault happening at this instant; Stored means confirmed memory and a supported last-test-failed bit explicitly unset. Pending-only or unknown status remains unclassified, not Stored or Cleared. An empty or missing response never proves a fault was cleared. Raw three-byte DTCs are displayed as six hexadecimal digits; BMW-specific descriptions and module identity mapping are not verified.

The offline test renderer shows partial coverage, full fixture review and a separate simulated QR. Only fully answered, fresh, positive fixture results with at least one eligible record and all records visible (maximum five) can prepare the bounded QR. Pending/unclassified rows are omitted and the QR shows the eligible/omitted counts. The payload always includes mode "preview" and TEST modules, so it is not eligible for the vehicle importer. No actual Garage import, live fault scan, automatic sync or fault clearing has been performed.

## V0.8.0 qualification and limitations

- The pinned Store source supports the repo-tree listing, ID7 restriction, SDK donor build and renderer capability dependency. The published contract names Node 8.16.2 and Python 3.12; the preview workflow now checks staged JavaScript and renders the actual drawing code under that Node version. The pinned builder also generates ID8 UI resources; the source listing intentionally restricts the supported platform to ID7. Do not sideload an archive outside the qualified source path.
- The upstream diagnostic audit exercises the unmodified pinned guard and simulated shared notifications: identical module/service responses can reach two listeners, and queue cancellation does not terminate work already started. The upstream mixed G20/F-series address table is not evidence for this vehicle.
- The desktop-only qualification model enforces fixture topology, positive correlation and source identity, one outstanding request, pacing, absolute deadlines, bounds on response-pending, freshness, explicit safe state, cancellation, and full coverage. Those tokens, state and timings are hypothetical fixture assertions, not verified TASU behavior or vehicle timings; qualification code is not packaged and cannot reach a car.
- The reproducible watch patch adds an optional notification observer, invalidates outdated in-flight getter results after a reported availability change, and drops updates on shutdown. A fake native binding verifies transition behavior; actual native event delivery and late notifier ordering require on-unit verification.
- Independent QR scans from rendered fixture PNGs verify preview-only batch data and the absence of decodable codes in blocked/review-only screens. This is not an iPhone or head-unit scanner test. The qualification evidence artifact provides a per-file SHA-256 inventory of the exact SDK-free source candidate (not a signed release).
- No installable package, native diagnostic adapter, real-data Garage import, Store registration, or firmware change is authorized or performed. The detailed gate-by-gate plan is at qualification/CONTROLLED-TEST-PLAN.md in the project repository.

## Remaining gates

1. Owner-approved non-modifying preflight: confirm the actual head-unit software, existing Store and renderer compatibility, donor/build availability and supported recovery path. Inspect these only; do not install, add a source, connect a diagnostic tool or grant permissions during preflight.
2. Verify the unit's catalog getter/notifier mappings and stable signal availability, including stationary values and both missing and returning providers.
3. In a controlled parked environment verify the candidate's SDK build, UI layout, app lifecycle, and removal without firmware changes. No vehicle deployment is authorized by this document.
4. Verify explicit review/export and Garage receipt with real user-authorized odometer data.
5. Verify real ECU identities/topology and exact diagnostic response envelopes using documented, authorized read-only access; do not assume functional broadcasts or arbitrary addresses are safe. Before enabling even the read-only scan, establish a narrowly restricted transport, parked/ignition/sleep and session checks, rate/timeout limits, positive-response identity validation, and on-unit cancellation and lifecycle tests. Live fault collection and explicit owner-approved Garage fault import remain unimplemented.

No estimated readings, personal data, authentication tokens or car-specific logs belong in GitHub or build artifacts.
