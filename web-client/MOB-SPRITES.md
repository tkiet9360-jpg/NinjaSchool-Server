# Original mob sprite protocol

The browser does not reuse NPC character sprite folders for monsters. The original client requests each mob/NPC template's visual data from the server.

## Request and response

- Client request: `NOT_MAP` envelope (`-28`) with subcommand `REQUEST_MOB_TEMPLATE` (`-108`) and one unsigned-byte template ID.
- Server response: command `REQUEST_NPCTEMPLATE` (`-108`), with:
  1. signed 16-bit template ID
  2. signed byte fly type
  3. unsigned-byte image count, then each image as a signed 32-bit length plus raw image bytes (templates 98 and 99 are a verified exception: the original client reads one blob and reuses it for three frame slots)
  4. boolean indicating optional boss move/attack sequences
  5. optional movement sequence and attack sequences
  6. signed 32-bit metadata-presence/length value; when positive, atlas rectangles and animation frames follow

The H5 transport now requests unique template IDs after each map-info packet, decodes the response, and emits a `mob-template` event. The canvas renderer stores the server-supplied images and uses them for ordinary mobs. For bosses it uses the verified frame-component atlas rectangles and offsets when those records are present.

## Verified legacy and modern frame records

- Atlas rectangle: signed-byte ID, unsigned-byte x/y/width/height.
- Frame list: signed 16-bit frame count.
- Frame: unsigned-byte component count; each component has signed 16-bit dx/dy and signed-byte image-info index.
- For template IDs 236 and above, each component also has signed-byte flip and on-top flags. The record then includes a byte-sized sequence count with signed 16-bit frame indices, one legacy byte, three character-frame arrays (slots 0, 1 and 3; slot 2 is intentionally absent), three splash indexes, and a final auxiliary image-info count.
- For template IDs below 236, the legacy frame records are followed by a signed 16-bit count of short values that the original client skips.

These layouts are ported from the original decompiled client `Controller.cs` methods `readDataMobOld` and `readDataMobNew`, and `Mob.paint()`.

## Limits still remaining

The current browser renderer is an initial implementation. Ordinary mobs use the original bottom-center anchor and default right-facing direction from `Mob.dir = 1`; they mirror only when a later server update supplies `dir <= 0`. Boss atlas frames use their component offsets and flip flags. It does not yet reproduce every original mob state, attack/death animation, all boss layer-order details, special effects, and template-specific exceptions. A live-server visual test is still required. If a template is not returned by the server, the map retains a diagnostic marker instead of guessing a sprite.
