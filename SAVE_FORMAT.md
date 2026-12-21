# RC15 franchise format notes

Scope is the tested PPSA34063 installation. The save container holds Profile0 and BeAGM numbered directories. Keep NAME and sce_sys from the matching original along with DATA and INDEX. The raw editor export lacks the entire console slot. In an isolated run with only the export, the game offered Start Career. Never infer identity from a renamed folder. The version digest identifies an input revision, not a guarantee of format compatibility.

The adapter parses compressed frames and roster tables using the pinned editor. Check frame count, boundaries, record shape and supported fields before staging. The offsets below are relative to a decoded player, never absolute DATA offsets. Preserve unknown bytes. Reparse after export and validate integrity checks and intended changes. Do not bypass size refusals. The single assigned-number exception permits bounded growth under 4 KiB for the tested 11-frame layout.

|Location|Observation|Scope|
|---|---|---|
|+0x8C|Little-endian player ID for XSWT in YQgr, dXSB team, sVRt assigned number|Check registration before editing|
|+0x175 and +0x176|Preferred and assigned numbers|Assigned also needs sVRt. NHL test verified 18 to 78|
|+0x1D5|10 minus potential level|Levels 1 through 10, labels depend on position|
|+0x1D2|Accuracy 0 high, 1–3 medium, 4–5 low|Older cards can show Exact. Not all codes verified visually|
|+0x1C2|Fighting 0 through 3|Never to Often. Behaviour unmeasured|
|+0xA0, +0x14C, +0x16C|Salary, remaining term, contract type|No verified yearly clause flags|
|+0x2E8 to +0x2FF|Six little-endian words on one 964-byte skater layout|Experimental. Only allow 9,1,11,2,tier,2. Elite Edges at +0x2F8. Specialist 1, All-Star 2 inferred from reordered save, Elite 3|

All-Star to Elite reordered the first two words and changed +0x2F8. Elite to Specialist changed only +0x2F8 in the player. Do not assume other abilities or goalies use this arrangement. Frame 6 also changed on game saves. Its relationship to ability storage remains unresolved.
