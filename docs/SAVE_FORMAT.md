# RC15 franchise format notes

Scope is the tested PPSA34063 installation. The save container holds Profile0 and BeAGM numbered directories. Keep NAME and sce_sys from the matching original along with DATA and INDEX. The raw editor export lacks the entire console slot. In an isolated run with only the export, the game offered Start Career. Never infer identity from a renamed folder. The version digest identifies an input revision, not a guarantee of format compatibility.

The adapter parses compressed frames and roster tables using the pinned editor. Check frame count, boundaries, record shape and supported fields before staging. The offsets below are relative to a decoded player, never absolute DATA offsets. Preserve unknown bytes. Reparse after export and validate integrity checks and intended changes. Do not bypass size refusals. Growth up to 32 KiB is allowed for the tested 11-frame layout.

|Location|Observation|Scope|
|---|---|---|
|+0x8C|Little-endian player ID for XSWT in YQgr, dXSB team, sVRt assigned number|Check registration before editing|
|+0x175 and +0x176|Preferred and assigned numbers|Assigned also needs sVRt. NHL test verified 18 to 78|
|+0x1D5|10 minus potential level|Levels 1 through 10, labels depend on position|
|+0x1D2|Accuracy 0 high, 1–3 medium, 4–5 low|Older cards can show Exact. Not all codes verified visually|
|+0x1C2|Fighting 0 through 3|Never to Often. Behaviour unmeasured|
|+0xA0, +0x14C, +0x16C|Salary, remaining term, contract type|Yearly clauses are listed below|
|+0x2E8 (skater), +0x264 (goalie)|Three X-Factor IDs, then three tiers, as 32-bit words|Empty slot is FFFFFFFF with tier 0. Tiers are Specialist 1, All-Star 2, Elite 3|
|+0x137 and +0x141|Clause code and list size for ten contract years|0 none, 1 M-NTC, 2 M-NTC with NMC, 3 NTC, 4 NMC|
|+0xA6, +0x157, +0xAC|Extension salary, years and signing day|Matches what the game changed when players signed|
|+0xA8, +0x156, +0x158|Asking salary, asking years, talks left|Read only, except talks left on signing|
|+0x11A, +0x1AF, +0x1B6|Club, contract owner, previous club|Trades also update YQgr|

Draft picks are rows of JbDs, with year qFnd, round KWpX, original club GFcg and owner Uwdb. Trading block items are in hxCI. Lineup places are one-bit fields of YQgr, listed in python/front_office.py.

An isolated copy with an extension, a clause, an X-Factor, a trade and line changes loaded in NHL 27 and was saved again from the game. In that new save the edited player records and picks were unchanged. The game rewrote 20 lineup rows and its trading block items itself. Exports that grow the save are limited to 32 KiB.

## INDEX and DATA layout

Each INDEX entry is a 32-byte name, a span count, the logical size, then 32 bytes per span: start, end and 16 more bytes. Four records are normal: the franchise, `__SaveLoadFileInfo`, `__SaveLoadMetaData` and `__SaveloadVer`.

- A record in one span has zeros in its 16 extra bytes. INDEX is then 320 bytes.
- A record in two spans has one nonzero value in each span: in the first 8 extra bytes of span 1 and the last 8 of span 2. INDEX is then 352 bytes. The values look like next and previous pointers from the game's memory. This is inferred.
- The split appears when the game saves a larger franchise over an existing slot. The first span keeps the old length and the rest goes at the end of DATA. Seen directly when the game saved a grown record over a one-piece slot. Saving to another used slot can therefore cause a split too.
- When the new record is smaller, the game keeps the file length and leaves unused bytes.

`vendor/editor/nhl27_layout.py` writes every record in one span with zero extra bytes. Names, INDEX order, physical order and logical bytes stay the same. An export uses it only when the change does not fit in place.

Tested in NHL 27 on isolated copies on December 24, 2026:

| Slot | Change | Result |
|---|---|---|
| BeAGM3 | Rewrite only, no edit | Loaded, saved, restarted, loaded |
| BeAGM2, 3, 6, 7 | Trade and line change | Loaded, saved, restarted, loaded. Both edits were still in the saves the game wrote |
| BeAGM3 | Same edits, padded so DATA is 47,260 bytes larger than the original | Loaded, saved, restarted, loaded. Both edits were still there |

To repeat the round-trip tests, set BLUE_OFFICE_SLOT to a franchise slot inside a blueline- trial folder and run test_front_office.py.
