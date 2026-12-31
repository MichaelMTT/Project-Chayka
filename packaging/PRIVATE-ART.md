# Private Windows artwork build

Local use only. Do not publish the installer, source artwork, snapshots or staging files. The regular release and updater stay art-free. Use a new isolated worktree with a matching installed Electron runtime, .NET Framework 4, Python with Pillow and the existing reviewed local reference folder. Its coverage report, artwork junction and verified NHL Metadata must already exist. From the worktree root in PowerShell, with $ref pointing to that folder, run each step only if the preceding one succeeded.

    npm.cmd run build:game
    node packaging/package_native.mjs --private-test
    node packaging/private-identity.mjs $ref
    python packaging/private_art.py $ref
    .\packaging\compile-private.ps1

Only the private EXE and adjacent checksum under trials/private-tester are needed. Check the digest before running. The hash detects corruption and does not establish publisher identity. To test extraction, run the EXE with --verify from a short disposable folder. Check exit code zero and verified.txt beside it. This does not create a shortcut or start the app.

Choose Yes for art. The installer opens the private folder containing Play Chayka Private. It does not start the game. The private runtime stores careers and settings in `%APPDATA%\Project Chayka Private Test` and does not start the release updater. Never substitute a public portable ZIP. Select the installed Chayka Assets in local roster settings if another preference takes priority, then choose its NHL Metadata subfolder in the NHL metadata picker. These files provide identity matching only. No rights to distribute third-party artwork are implied.

Existing art is verified and reused. A different default folder is preserved and a separate copy is offered under Private-<digest>. If both locations conflict, installation stops. Updates stage versioned builds alongside the art. Failed extractions may leave inactive tmp folders. Use a short local path for verification to stay within Windows path limits.
