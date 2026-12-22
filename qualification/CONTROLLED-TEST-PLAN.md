# DADDA 5 — controlled qualification plan (0.8.0)

**STOP: no installation or head-unit change is authorized by this plan.**
This is a gated plan, not instructions to root or flash a head unit. The
offline candidate is not an installable release. No diagnostic requests are
enabled. Never substitute estimated readings or simulation for the car's data.

## Gate A — non-modifying preflight (owner approval required)

Use the car's existing menus / existing approved tooling, with the vehicle safely
stationary. Collect only the information needed for compatibility. Record it
privately; redact VIN, connected account identifiers, serial numbers, credentials,
locations, and other identifiers before sharing screenshots or reports.

| Evidence | Acceptance |
| --- | --- |
| Current head unit's iDrive generation and software/integration version | ID7 verified on the actual car; exact software version documented |
| Existing MGU Store presence and version, if any | Existing supported Store identified; no new Store installation, root, or exploit |
| Existing renderer capability and version | Compatible renderer already present; do not install a tool automatically |
| Existing Python/build support and stock SDK donor availability | Confirm from the installed software's documented capability/status; no SDK extraction or redistribution |
| Recovery path | Existing documented app removal/recovery route confirmed; no firmware rollback assumed |
| Vehicle state | Vehicle stationary and in P, secure surroundings; follow BMW-approved power-support requirements for any future extended diagnostic or install session |

If anything is unknown, unsupported, absent, or requires changing the head unit,
stop here. Do not add a source, connect to a diagnostic interface, install a
renderer, alter firmware, or initiate a diagnostic request during Gate A.

## Gate B — staging / installation (separate explicit approval)

Proceed only if Gate A passes and the owner authorizes this exact candidate.
Review the candidate integrity inventory, exact commit, current installed Store,
supported ID7 build path, and dependency behavior before any installation.
Use a private controlled source on a supported existing Store; never use the
nonfunctional SDK stub or preview artifact as an installable package. The
repository tree is not published or registered as a live Store source yet.
Never enable unreviewed auto-update, install root/native tools, or modify OEM
firmware. Abort if the Store plans prerequisite installs or any unexpected
system alteration. Do not attempt this stage while driving.

## Gate C — on-unit read-only verification (after B)

Do not create or import synthetic vehicle readings. Compare directly to the
instrument cluster and trusted factory readings. No road test is required for
initial qualification.

1. Confirm the tile starts, exits, returns, and renders properly with no
   new system error or instability. Confirm Settings and each page.
2. Check stationary available signals and units: oil/coolant, engine RPM,
   zero speed, odometer, fuel/range, battery charge, tyre pressures/targets,
   and temperatures. Unsupported or stale signals should disappear, not
   display invented values. Do not force engine operation to obtain missing
   values during this gate.
3. Verify that Gearbox P and vehicle-speed provider notifications are current;
   check the Garage gate requires all three availability notifications and
   fresh actual values. If stable parked selectors are not refreshed, keep the
   QR locked; don't broaden permissions to force it.
4. Verify app foreground/focus, pause/stop, cancellation, screen exit, and
   provider outage behavior in a safe stationary controlled setting. Never
   deliberately create movement, a bus interruption, or a vehicle fault.
5. Verify the Faults page remains locked. It must not scan an ECU, clear fault
   memory, request a session change, wake the bus, or use real or simulated
   fault codes. No diagnostic permission changes are authorized.
6. Verify the documented Store removal route; if tested, confirm normal OEM
   UI behavior afterwards. Stop at first abnormal warning, persistent
   resource problem, screen failure, or unexpected vehicle behavior. Exit the
   custom app, use the supported owner recovery/removal option if safe, and
   seek qualified BMW support if OEM functions are affected. Do not improvise
   a firmware flash.

### Separate real-data authorization

Only after successful stationary verification: review the actual odometer on
the vehicle and in the QR. A user-authorized signed-in Garage import is a
separate write to the journal. Preserve the batch ID for any retry; verify
the receipt, do not estimate mileage or test with fake faults. No silent
automatic sync is implemented.

## Gate D — future native fault reading (blocked)

The pinned read-only guard refuses fault-memory reads. The generic TASU
response event currently presents ECU address and UDS payload, not a verified
request identity. The desktop trace model supplies synthetic correlation
tokens solely to test the behaviors we would require from a future proven
adapter. Neither the test nor a matching ECU/service proves real identity.
The upstream ECU table mixes G20 and F-series examples; it is not the G30's
actual verified topology. No addresses are authorized by this plan.

A documented and authorized transport that can independently establish
request/response attribution, isolation from concurrent clients, cancellation
and bounded timing is needed. Verify it against the specific unit and an
actual module inventory with qualified support. Until then, do not grant
diagnostic permissions, broadcast, scan, probe, change sessions or add
clear/reset commands. Owner approval alone does not resolve this engineering
blocker.
