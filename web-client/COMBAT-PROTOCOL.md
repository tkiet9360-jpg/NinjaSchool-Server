# Combat packets currently decoded by the H5 client

The original Java server uses the following combat broadcast payloads. The H5 client decodes these messages but does not yet claim to reproduce the original skill animation/effect system.

## Player attacks monsters

Command: `Cmd.PLAYER_ATTACK_NPC` (60)

Payload:
1. attacker player ID: signed 32-bit integer
2. skill template ID: unsigned byte
3. target monster indexes: one or more unsigned bytes, continuing to the end of the packet

The server writes this in `Player.doAttackNpc()` before calling `sendLimitSpace(message, true)`, which distributes the attack message to nearby clients. The H5 transport emits `player-attack-npc` with `playerId`, `skillId`, and `mobIndexes`.

## Player attacks players

Command: `Cmd.PLAYER_ATTACK_PLAYER` (61)

Payload:
1. attacker player ID: signed 32-bit integer
2. skill template ID: unsigned byte
3. target player IDs: one or more signed 32-bit integers, continuing to the end of the packet

The server writes this in `Player.sendShowAtt()`. The H5 transport emits `player-attack-player` with `playerId`, `skillId`, and `targetPlayerIds`.

## Current limitations

- The H5 client can now parse and dispatch both server combat events, with tests for the payload layouts.
- The original client has additional skill-specific frame, projectile, hit, and effect behavior. These are not inferred from the packet alone and are not yet rendered by the H5 client.
- Do not treat the attack button's successful send as proof that the server accepted or applied damage; only server-side state changes can confirm that.
- No public multiplayer server is deployed. End-to-end combat has not yet been tested with two browser clients.

## Source references

- `src/com/tgame/ninja/model/Cmd.java`: command IDs.
- `src/com/tgame/ninja/real/Player.java`: `doAttackNpc()`, `sendShowAtt()`.
- `src/com/tgame/ninja/real/Map.java`: nearby-player broadcast helper `sendToPlayer()`.
- `web-client/data.js`: `parsePlayerAttackNpc()`, `parsePlayerAttackPlayer()`.
- `web-client/transport.js`: `player-attack-npc`, `player-attack-player` events.
