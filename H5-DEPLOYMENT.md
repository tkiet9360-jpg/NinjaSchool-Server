# Ninja School H5 deployment checklist

This branch contains an H5 browser client and a WebSocket-to-TCP bridge for the original Java server. The bridge is transport only; it does not replace the Java game server.

## Verified build requirements

- Java source/target: 23 (from `nbproject/project.properties`).
- Build tool: Apache Ant.
- Build command: `ant -noinput clean jar`.
- Main class: `com.tgame.ninja.server.GameServer`.
- Runtime configuration: `server.properties` in the process working directory.
- Required runtime environment variables: `SERVER_PASSWORD`, `DATABASE_PASSWORD`, and `DATABASE2_PASSWORD`. The Java server now refuses to start if any is missing; keep these values in the hosting provider's secret environment settings, never in Git.
- Required original game assets: keep the repository's `data/` directory alongside the server runtime; the server loads files under `data/link/`.
- Database schemas: `ninja.sql` and `tgame.sql` are both present in the repository. Review/import them into separate databases matching the configured database names before starting the server.

## Network layout

1. Run MySQL and the Java server in a private network.
2. Java game TCP listener defaults to port `14444`.
3. Java web listener defaults to port `19999`; confirm its purpose and firewall policy from the server code before exposing it.
4. Run `websocket-bridge` in a network that can reach the Java server's private address and TCP port `14444`.
5. Publish the bridge behind HTTPS/WSS. Set `TCP_HOST`, `TCP_PORT=14444`, and `ALLOWED_ORIGINS` to the exact deployed H5 origin.
6. Keep the Java TCP port private. Do not expose MySQL publicly.

## Secrets and safety

- Never commit database passwords, API tokens, or production credentials.
- The tracked `server.properties` has its password fields blank. Supply the three required values as environment secrets at runtime.
- The checked-in `server.properties` is a template/configuration file and currently uses localhost database endpoints; create a deployment-specific copy on the server.
- Restrict bridge origins, connections, and network access. Origin filtering is not user authentication; add an authentication/rate-limit layer before opening the service to public users.
- Do not publish the Java server until database imports, asset paths, account login, character selection, and a two-client session have been verified.

## Current verification

GitHub Actions on the H5 branch runs:
- JavaScript syntax and H5 protocol/data/map tests.
- Original Java server compilation with Java 23 and Ant.

A green build confirms compilation and automated tests only. It does not prove that a live MySQL-backed server is running or that browser login works end-to-end.
