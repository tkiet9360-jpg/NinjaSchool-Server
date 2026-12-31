# Original player appearance fields (verified server source)

This note records only the appearance semantics confirmed in the Java server source. It does **not** claim that the binary `nj_image` / `nj_part` tables have been decoded.

## Appearance packet order

`Player.sendUpdateInfoMe2Char()` and `Player.playerLoadAll()` write the visible-character fields in this order:

1. player ID, clan name and optional clan type
2. invisible flag, PK type, class ID, gender
3. head part ID (equipped head slot 11 when present; otherwise the character's base `headId`)
4. name, current HP, max HP, level
5. weapon part, body part, leg part, pet/NPC ID
6. x/y coordinates, HP/MP buffs, effects, main-character and clone flags

The H5 decoder reads these into `headPart`, `weaponPart`, `bodyPart`, and `legPart`.

## Equipment slot mapping

For a player using equipment, the server calls `getPartBody()` with these UI slot indexes:

- `1` → weapon part
- `2` → body/clothing part
- `6` → leg/pants part
- `11` → head part (handled separately; falls back to base `headId`)

Each equipped part value comes from `itemBodys[slot].template.part`. An empty slot returns `-1`.

For a normal player character without a clone, the server instead sends the base `weaponId`, `bodyId`, and `legId`, and pet/NPC ID `-1`.

## What is not yet verified

- The exact record format of `data/array/nj_image` and `data/array/nj_part`.
- How a part ID maps to image IDs, crop rectangles, offsets, and animation frames.
- Layer order and per-frame animation timing for head/body/legs/weapons.
- The special pet/NPC appearance IDs beyond the two cases explicitly mapped in the server.

Do not render guessed sprite crops from these tables. Keep the current diagnostic player markers until the original table format or an original client decoder is available.

## Source references in this repository

- `src/com/tgame/ninja/real/Player.java`: `sendUpdateInfoMe2Char()`, `playerLoadAll()`, and `getPartBody(int indexUI)`.
- `web-client/data.js`: `parsePlayerAppearance()`.
- `src/com/tgame/ninja/server/ServerController.java`: raw `dataImage` and `dataPart` blobs are sent as part of update-data; the server does not decode those tables.
