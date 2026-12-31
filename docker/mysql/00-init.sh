#!/bin/bash
set -Eeuo pipefail

: "${DB_APP_PASSWORD:?DB_APP_PASSWORD is required}"

# SQL-escape the configured password without logging it.
password_sql="$(printf '%s' "$DB_APP_PASSWORD" | sed "s/'/''/g")"

mariadb --protocol=socket -uroot -p"$MARIADB_ROOT_PASSWORD" <<SQL
CREATE DATABASE IF NOT EXISTS ninja CHARACTER SET utf8 COLLATE utf8_general_ci;
CREATE DATABASE IF NOT EXISTS tgame CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;
CREATE USER IF NOT EXISTS 'ninjaapp'@'%' IDENTIFIED BY '$password_sql';
ALTER USER 'ninjaapp'@'%' IDENTIFIED BY '$password_sql';
GRANT ALL PRIVILEGES ON ninja.* TO 'ninjaapp'@'%';
GRANT ALL PRIVILEGES ON tgame.* TO 'ninjaapp'@'%';
FLUSH PRIVILEGES;
SQL

# The SQL dumps do not create/select databases; import into the intended schemas.
mariadb --protocol=socket -uroot -p"$MARIADB_ROOT_PASSWORD" --database=ninja < /opt/init/ninja.sql
mariadb --protocol=socket -uroot -p"$MARIADB_ROOT_PASSWORD" --database=tgame < /opt/init/tgame.sql
