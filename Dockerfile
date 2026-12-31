# Build the original NetBeans/Ant Java server with the project's pinned Java level.
FROM eclipse-temurin:23-jdk AS build
RUN apt-get update && apt-get install -y --no-install-recommends ant \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /src
COPY . .
RUN ant -noinput clean jar

# Runtime image: keep the original data tree and JDBC/runtime libraries.
FROM eclipse-temurin:23-jre
WORKDIR /app
RUN useradd --system --home-dir /app --shell /usr/sbin/nologin ninja
COPY --from=build --chown=ninja:ninja /src/dist/Ninja.jar /app/dist/Ninja.jar
COPY --chown=ninja:ninja lib/ /app/lib/
COPY --chown=ninja:ninja data/ /app/data/
COPY --chown=ninja:ninja server.properties /app/server.properties
RUN mkdir -p /app/output /app/logs && chown -R ninja:ninja /app
USER ninja
EXPOSE 14444 19999
CMD ["java", "-cp", "dist/Ninja.jar:lib/*", "com.tgame.ninja.server.GameServer"]
