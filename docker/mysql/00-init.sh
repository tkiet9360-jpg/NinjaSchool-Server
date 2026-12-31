#!/bin/bash
set -Eeuo pipefail

: "${DB_APP_PASSWORD:?DB_APP_PASSWORD is required}"

# Encode the password as a hex SQL string literal so punctuation cannot break
# the initialization SQL. The account is restricted to the private Compose network.
password_hex="$(printf '%s' "$DB_APP_PASSWORD" | od -An -tx1 | tr -d ' \n')"

mariadb --protocol=socket -uroot -p"$MARIADB_ROOT_PASSWORD" <<SQL
CREATE DATABASE IF NOT EXISTS ninja CHARACTER SET utf8 COLLATE utf8_general_ci;
CREATE DATABASE IF NOT EXISTS tgame CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;
CREATE USER IF NOT EXISTS 'ninjaapp'@'%' IDENTIFIED BY x'$password_hex';
ALTER USER 'ninjaapp'@'%' IDENTIFIED BY x'$password_hex';
GRANT ALL PRIVILEGES ON ninja.* TO 'ninjaapp'@'%';
GRANT ALL PRIVILEGES ON tgame.* TO 'ninjaapp'@'%';
FLUSH PRIVILEGES;
SQL

# The phpMyAdmin dumps do not issue CREATE DATABASE or USE statements.
# Import each one explicitly into its intended schema.
mariadb --protocol=socket -uroot -p"$MARIADB_ROOT_PASSWORD" --database=ninja < /opt/init/ninja.sql
mariadb --protocol=socket -uroot -p"$MARIADB_ROOT_PASSWORD" --database=tgame < /opt/init/tgame.sql
