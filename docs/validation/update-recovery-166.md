# Update recovery and asset ownership (#166)

Decision on 72253bdb, also checked with #189 at 5b95431. Keep independent builds. A shared writable directory, junction or hardlink could let an edit damage the running copy and rollback together. There is no protected shared store or independent repair source on a disconnected installation today.

## Current ownership

- packaging/assets.mjs pins the sorted path and content digest for 17,861 files. packaging/package_native.mjs copies and verifies Chayka Assets beside the executable, then records the whole tree. Installer.cs extracts the portable payload into a temporary directory, marks it complete, renames it and sets the shortcut.
- src/main/chayka-art.cjs reads six CSV tables and resolves PNG/JPEG requests within the real folder. chayka-preload.cjs exposes read, choose and forget. src/renderer/sim/ui/art.ts parses tables and generates image URLs. The app writes the choice to userData/art.json. An explicit null disables artwork. chayka-smoke.cjs supplies its own test folder, so a smoke pass alone cannot establish that bundled art works.
- chayka-files.cjs stages target paths independently. chayka-update.cjs switches the shortcut only after restart approval. chayka-cleanup.cjs keeps the active and previous successful builds and compares older trees with their full receipts before unlinking known files. Moving art out invalidates this comparison. Pointing into an older build makes its lifetime unsafe. Even an explicitly chosen folder could be inside an old build and must be protected before collection.

## Proposed next experiment, outside this change

Prototype **independent indexed packs** with invented data first. Reduce file opens on Windows while retaining separate rollback bytes. This still costs a second copy. Do not enable cross-build sharing until independent offline recovery from corruption of any shared bytes is proven.

1. Keep the portable and installer layout and ranged index compatible. Only a capable updater and target with an explicit format marker may stage a pack. On first migration read the bundled paths only, verify each against the target, and write a new private pack in staging. Never move a live file. Use the current full layout for older builds, unsupported storage or an unrecognized format. Stop cleanly if space is insufficient.
2. For identical target asset sets, stream the pack once into a fresh exclusive file and verify each slice against target hashes. Reject duplicate, overlapping, out-of-bounds or unsafe names and offsets. For a changed set reuse verified slices, omit removed entries and request only missing or changed ranges with approval. Never treat a receipt or timestamp as proof. Full repair must independently recheck every slice and rebuild in a fresh stage. Offline failure leaves the shortcut untouched.
3. Keep the folder override and disabled state ahead of the default provider. Validate packed reads against the build's verified index before parsing or decoding. Do not pack user selections, saves or settings. Define a new physical cleanup receipt separate from the logical target manifest. Mark complete last. Skip unknown, modified, linked, locked or user-selected paths and retain the previous independent build.
4. Gate on installed Windows tests with a disposable career. Compare cold and warm check, staging, restart to playable, bytes and disk use. Test legacy upgrade and rollback offline, default CSV and portrait loading without smoke overrides, disabled and custom art, same-size corruption, truncation, bad offsets, added and removed artwork, interrupted range, full disk, locked pack, forced exit before completion and after shortcut change. Confirm retry, original career reopen and preservation of custom files through three successful launches and cleanup.

## Regression in this change

Run node --test tests/js/betaUpdate.test.cjs. The Update action receives a simulated connection reset on the second range or a simulated disk-full error after one real byte of that file was written. Both follow a verified package file. Check that no partial stage survives, no shortcut or relaunch occurs, the existing files survive, and retry produces a complete build. This exercises caught errors only. A process kill bypasses finally and needs a separate orphan recovery test.

## Windows interrupted staging

On Windows with Node 24.4.0, run `node --test tests/js/betaUpdate.test.cjs tests/js/nativeUpdate.test.cjs`. A child process exits during a staged update. Retrying the same manifest through the update action can reclaim a dead process's marked incomplete copy after checking its directory identity and verifying all remaining files. Legacy folders without a marker, other targets and completed builds are left alone. A valid build interrupted after the shortcut changes may still be the user's recovery copy.

The independent Windows fixture exercised the real update action with simulated Electron and network adapters, 128 invented assets and 132 files total. After an exit on the second range, retry reclaimed the partial copy and verified the replacement. Three staged updates retained the active and previous successful builds. The career marker and custom file were unchanged. An exit after the simulated shortcut switch preserved both verifiable copies. The fixture did not test an installed game, device login, physical disk exhaustion or power loss. Representative performance and installed recovery remain open under #166.
