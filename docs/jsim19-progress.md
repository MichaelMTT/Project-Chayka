# jsim19 progress

## Target 1.2

Branch `jsim19/watchlist-portraits` from MichaelMTT/blue-line master `1850ea0c9baa480762a4644dd16a785e12a82199`.

- `0135aa4` validates the active source in custom, linked, game and initials order. Rejects stale writes and late scan results.
- `1177951` adds explicit named watchlists and a read-only Abilities and gear section. No app version, save format or game automation changes.
- [Verification and migration](watchlist-portraits.md) records 115 Python and 24 Node passes, successful build and diff checks, Windows viewport and keyboard results and remaining limitations.

## Integration contract

No new shared API required. ProfileEquipment receives the current Player and version string. It calls the existing fields reader with a snapshot version, byte offset, numeric player ID and empty values. Example fixture request and response fragment follow.

~~~json
{"version":"fixture","offset":1234,"playerId":7,"values":{}}
~~~

~~~json
{"helmet":{"value":23,"choices":{"23":"CCM FitLite"}}}
~~~

Helmet, jersey tuck, shoulder pads and experimental Elite Edges use unitless numeric choice codes. Missing or unknown values are omitted. Failed reads prompt reopening. The portrait source action uses the existing photos bridge and returns a display label. A changed snapshot or installation invalidates outstanding operations.

## Next review

Use disposable same-slot, same-team franchises. Copy v1 into a named list in the first, reopen the second and confirm it starts unselected. Check a known eligible skater against the game for Elite Edges and gear. Repeat keyboard navigation and assistive technology checks in the packaged target build. Live NHL rendering, a full screen-reader pass and multi-season continuity are unverified.

After review and merge, branch from updated master for 1.3. Start with organization depth and NHL/AHL lineup fixtures. Keep special teams and lineup proposals local until deployment is verified. Include injury, captain and waiver indicators only where supported.
