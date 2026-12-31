# Ninja School H5 — server data packet layouts

Source of truth: `src/com/tgame/ninja/server/ServerController.java`, methods
`messageData(Session)`, `messageItem(Session)`, `messageMap(Session)`,
`messageSkill(Session)`; and `src/com/tgame/ninja/io/Message.java`.

All four packets are sent as a `NOT_MAP` outer command (-28), followed by the
subcommand byte. The payload layouts below begin **after** that subcommand byte.
All numeric fields use Java DataOutputStream big-endian encoding. Java
`writeUTF` is modified UTF-8 with a 2-byte unsigned byte-length prefix.
Counts written with `writeByte` are unsigned when decoding; shorts are signed
unless the application treats them as IDs.

## UPDATE_DATA (-122)

1. data version: byte.
2. Five length-prefixed binary blobs, in this order: arrow, effect, image,
   part, skill. Each blob is encoded by `Message.writeBytes`: signed 32-bit
   length followed by exactly that many bytes.
3. Task count: byte. For each task: entry count byte, then repeated pairs of
   task-id byte and map-id byte.
4. Experience table count: byte; repeated signed 64-bit values.
   For iPhone/Android session versions other than 108, the server sends 110
   entries; version 108 receives the full `Player.exps1.length`.
5. Seven upgrade/cost tables, each encoded as count byte then count signed
   32-bit integers, in order: crystals, upClothe, upAdorn, upWeapon,
   coinUpCrystals, coinUpClothes, coinUpAdorns, coinUpWeapons, goldUps,
   maxPercents. (The source currently writes ten tables; keep all ten.)
6. Effect-template count byte; each entry: id byte, type byte, name UTF,
   iconId signed short.

## UPDATE_ITEM (-119)

1. item version byte.
2. Item-option count byte; each: option name UTF, option type byte.
3. Item-template count unsigned short; each: type byte, gender byte,
   name UTF, description UTF, level byte, iconId short, part short,
   isUpToUp boolean.

## UPDATE_MAP (-121)

1. map version byte.
2. Map count byte; each map name UTF.
3. Player-template count byte; each: name UTF, headId short, bodyId short,
   legId short, menu group count byte. For each menu group: item count byte,
   then that many UTF strings.
4. NPC-template count byte; each: type byte, name UTF, hp int,
   rangeMove byte, speed byte.

## UPDATE_SKILL (-120)

1. skill version byte.
2. Skill-option count byte; each option name UTF.
3. Class count byte; each class: name UTF, skill-template count byte.
4. Each skill template: skillTemplateId byte, name UTF, maxPoint byte,
   type byte, iconId short, description UTF, skill-level count byte.
5. Each skill level: skillId short, point byte, level byte, manaUse short,
   timeReplay int, dx short, dy short, maxFight byte, option count byte.
6. Each skill option: param short then option-template id byte. For option
   template IDs 37, 38, and 39, the server divides param by 100 before writing.

## Important implementation notes

- Do not treat the five UPDATE_DATA blobs as raw unprefixed byte arrays.
- Keep parsing bounded: validate every count/length against remaining payload
  and reasonable maximums before allocating or looping.
- Keep signed values signed where Java writes short/int/long; IDs may be
  normalized at the application layer after parsing.
- The current H5 protocol code has framing, modified UTF, XOR and character
  list primitives, but these four data packet decoders are not implemented yet.
- The server source's `messageData` writes **ten** integer tables after the
  experience table: crystals, three upgrade tables, four coin-upgrade tables,
  goldUps, and maxPercents.
- Do not assume a version handshake is complete merely because UPDATE_VERSION
  was received. The client still needs to compare versions, request each
  required data group, decode it, and send the exact acknowledgements required
  by the original client protocol.
