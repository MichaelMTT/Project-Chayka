# Temporary league artwork references

The pack points to the local collection through a Windows directory junction. In App settings, select its parent using **Choose folder**. When the pack contains the **NHL Metadata** directory, select that directory separately with **Choose NHL metadata folder**. Both selections work offline. Existing team and staff artwork continues to use the original tables. Missing portraits use generated fallbacks.

The staging command takes a local artwork folder, an absolute output parent outside Git, and optionally a verified offline NHL snapshot folder and a private reviewed binding file.

~~~text
node scripts/local-art-reference-pack.mjs <art-folder> <private-output-parent> [nhl-metadata-folder] [reviewed-bindings.json]
~~~

The output contains the artwork junction, a per-source-label CSV, a schema 1 JSON coverage report and optional digest-protected NHL metadata. Coverage counts source rows, including duplicates across leagues and non-competition labels. A present file is a path and file check. A logo reused by several rows is still one image, and a generic international mark does not verify a tournament-specific identity. The JSON lists the indexed marks, missing files, ambiguity and unmatched players. It includes local source paths and stays private.

Each reviewed binding specifies nhlId, gameId, officialName, officialBirth, nhlClub, localName, localBirth, localTeam and evidence. Keep these records local. Review the club and birth evidence before staging. The builder checks the reviewed values against both supplied sources. The app checks the binding against the selected roster and requires a matching birth date or a documented correction. Conflicting IDs and existing portrait mappings take priority over aliases.

Verified from the Windows desktop with a disposable career. The local folder and metadata loaded through Settings, a referenced recovered portrait decoded, and the mapping count persisted after reopening. No artwork was copied into the staged pack.
