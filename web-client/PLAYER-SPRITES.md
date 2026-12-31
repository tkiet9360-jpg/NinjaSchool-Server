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

Do not render guessed sprite crops from these tables. The binary table formats are now confirmed and decoded; retain diagnostic markers until the original pose offsets and drawing order are integrated.

## Source references in this repository

- `src/com/tgame/ninja/real/Player.java`: `sendUpdateInfoMe2Char()`, `playerLoadAll()`, and `getPartBody(int indexUI)`.
- `web-client/data.js`: `parsePlayerAppearance()`.
- `src/com/tgame/ninja/server/ServerController.java`: raw `dataImage` and `dataPart` blobs are sent as part of update-data; the server does not decode those tables.

## Binary table formats (now decoded)

The original J2ME-derived client source in `Phong940253/ninja-school-unity-decompile` confirms the record layouts used by the server's raw tables:

- `nj_image`: big-endian signed 16-bit record count, then for each image: unsigned 8-bit atlas index and four big-endian signed 16-bit values `x, y, width, height`.
- `nj_part`: big-endian signed 16-bit part count, then for each part: signed 8-bit type followed by per-frame records `imageId (signed 16-bit), dx (signed 8-bit), dy (signed 8-bit)`.
- Part type frame counts are `0 → 8`, `1 → 18`, `2 → 10`, `3 → 2`.

The client now parses both tables in `web-client/sprite-data.js`, validates truncation/trailing bytes, retains the decoded tables as `window.NinjaSchoolSpriteTables`, and runs synthetic decoder tests in CI. The parser has also been checked against the repository's actual binary files: `nj_image` contains 3,191 records and `nj_part` contains 282 records (types 0:102, 1:84, 2:87, 3:9), with every byte consumed and no trailing data. CI reads the real binary files and asserts those counts. Full player rendering still needs the original `CharInfo` animation/frame offsets and exact layer order integrated and tested against the live asset set.

## First verified standing pose

The original client `Char.CharInfo[0]` supplies the idle pose frame and offsets. The H5 client now resolves these four layers:

- weapon: part frame 1, offset (-9, 45)
- leg: part frame 1, offset (-7, 7)
- head: part frame 0, offset (-10, 32)
- body: part frame 1, offset (-11, 15)

The layer order follows the original character paint routine (weapon, leg, head, body). Left-facing characters mirror the horizontal offsets and sprite image. `resolveStandingPose()` provides these layers, and the map renderer loads their original `data/xN/Small{id}.png` images. Movement updates set facing direction from authoritative X-coordinate changes.

This is the first static idle pose only. Running, jumping, attacks, class coats, mounts, weapon effects, and the full 30-frame `CharInfo` animation table are not yet implemented. A live browser visual check is still required.
