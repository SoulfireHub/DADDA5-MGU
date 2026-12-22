# DADDA 5 release preparation (v0.5.1)

**Not a vehicle installation approval.** The current main branch contains app source and tests; it is not a complete MGU Store repository. The `dadda5-source-candidate-NOT-INSTALLABLE` workflow artifact is a prepared repository tree, not an installable package or a public Store listing.

- Pinned kit: https://github.com/cauliflowermossgrape/idrive7-apps/tree/c54e9009ea4962d6dc0abc8b695da93594d66a8a
- Store publishing rules: https://github.com/robertnisipeanu/mgu-store/blob/main/docs/PUBLISHING.md#3-repo-tree
- Official Store description: source builds can use the head unit's own stock SDK donor, so no SDK is redistributed.
- The source candidate declares ID7 only and contains the pinned builder, localization, platform and runtime files. It excludes the proprietary SDK and renderer binaries. The included LICENSE applies to the bundled upstream kit; no new license is assigned to the DADDA 5 application. The Store's existing compatible renderer is not assumed; verify on the actual unit.
- Offline Canvas frames use synthetic inputs only. An isolated structural package smoke test uses a deliberately nonfunctional SDK placeholder; its archives are deleted, never uploaded. These tests do not exercise BMW's real SDK, real SOME/IP catalog, on-unit install, GPU renderer, or uninstall. The upstream kit also includes stock app-platform permissions; the DADDA 5 telemetry fields are read/subscribe only and the application invokes no vehicle writes.
- No background diagnostic scans, writes, reset commands, firmware changes, autostart, or vehicle data upload.

## Garage data handoff

The signed-in Garage importer accepts schemaVersion 1, source "DADDA 5 Garage", mode "vehicle", batchId, observedAt and odometer (mi/km). The new local helper prepares an odometer-only batch from a currently available, recently observed signal in original kilometers. It is not automatically called, does not send anything, and must not be used with mock data. The owner must explicitly review and authorize a real batch for import. Hold the same batchId if retrying an approved import. No missing faults are interpreted as cleared; no fault data is included until a read-only source is validated.

## Remaining gates

1. Confirm the actual store supports this repo-tree schema, ID7, and a compatible renderer.
2. Verify the unit's catalog getter/notifier mappings and stable signal availability, including stationary values and both missing and returning providers.
3. In a controlled parked environment verify the candidate's SDK build, UI layout, app lifecycle, and removal without firmware changes. No vehicle deployment is authorized by this document.
4. Verify explicit review/export and Garage receipt with real user-authorized odometer data.
5. Read-only fault scan design, actual ECU support, and authenticated transport remain separate work.

No estimated readings, personal data, authentication tokens or car-specific logs belong in GitHub or build artifacts.
