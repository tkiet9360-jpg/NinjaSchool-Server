# Original player appearance and sprite rendering

This note distinguishes verified protocol/data formats from rendering features still awaiting a live browser check.

## Appearance packet order

`Player.sendUpdateInfoMe2Char()` and `Player.playerLoadAll()` write the visible-character fields in this order:

1. player ID, clan name and optional clan type
2. invisible flag, PK type, class ID, gender
3. head part ID (equipped head slot 11 when present; otherwise base `headId`)
4. name, current HP, max HP, level
5. weapon part, body part, leg part, pet/NPC ID
6. x/y coordinates, buffs, effects, main-character and clone flags

The H5 decoder reads these into `headPart`, `weaponPart`, `bodyPart`, and `legPart`.

## Equipment slot mapping

- UI slot `1` → weapon part
- UI slot `2` → body/clothing part
- UI slot `6` → leg/pants part
- UI slot `11` → head part (handled separately; falls back to base `headId`)

Equipped part values come from `itemBodys[slot].template.part`. An empty slot returns `-1`. Normal characters without a clone use base `weaponId`, `bodyId`, and `legId`.

## Binary tables confirmed from the original client

- `nj_image`: big-endian signed 16-bit record count, then each record is unsigned 8-bit atlas index plus four big-endian signed 16-bit values `x, y, width, height`.
- `nj_part`: big-endian signed 16-bit part count, then each part is signed 8-bit type and its frame records `imageId (signed 16-bit), dx (signed 8-bit), dy (signed 8-bit)`.
- Part frame counts: type 0 → 8, type 1 → 18, type 2 → 10, type 3 → 2.

The repository's real tables parse completely: 3,191 image records and 282 parts (types 0:102, 1:84, 2:87, 3:9), with no trailing bytes. CI asserts these counts and verifies all 1,568 distinct nonnegative image IDs referenced by parts that are inside the image table have an extracted `Small{id}.png` at one of the four resolution scales. Some negative part image IDs and IDs outside the table are not bundled sprites (the original client requests those dynamically); the H5 renderer skips them until that icon-request protocol is implemented.

The original client reads each image's crop from one of five large atlases. This repository also includes pre-extracted `data/xN/Small{id}.png` images, so the browser renderer can load the part frame's image ID directly at the selected resolution scale; it does not need to crop `Big0`–`Big4` in the browser.

## Character pose table and current renderer

The original `Char.CharInfo` contains 30 poses. Each pose has four entries in the table order head, leg, body, weapon. Each entry stores `[partFrameIndex, xOffset, yOffset]`. The original `Char.paintPart()` draws the weapon first (behind the character), then head, leg and body; the browser renderer follows that visual layer order.

The H5 client now includes the complete 30-pose table and resolves each part's image ID and per-frame offsets in `web-client/sprite-data.js`. The renderer loads the corresponding original `Small{id}.png` image, selects high-resolution asset variants for device pixel ratio, mirrors left-facing sprites using the original right-top anchor, and animates the five walking poses (pose indexes 2–6) while movement updates are arriving. Idle alternates between poses 0 and 1.

This is a first pass at the original character rendering. It does not yet reproduce every original status (attack, jump, fall, hit, mount, class coat, mask, hair and weapon effects). A visual check on the live server/browser is still required.

## Source references

- `src/com/tgame/ninja/real/Player.java`: `sendUpdateInfoMe2Char()`, `playerLoadAll()`, `getPartBody(int indexUI)`.
- `web-client/data.js`: `parsePlayerAppearance()`.
- `src/com/tgame/ninja/server/ServerController.java`: raw `dataImage` and `dataPart` blobs in update-data.
- Original client source: `Phong940253/ninja-school-unity-decompile`, especially `Char.cs`, `Part.cs`, and `SmallImage.cs`.
