# A single image: the built frontend goes inside the Java backend.
FROM node:22-alpine AS front
WORKDIR /front
COPY frontend/package*.json ./
RUN npm ci --no-fund --no-audit
COPY frontend/ ./
RUN npm run build

FROM maven:3.9-eclipse-temurin-21-alpine AS back
WORKDIR /back
COPY backend/pom.xml ./
RUN mvn -q -B dependency:go-offline
COPY backend/src ./src
COPY --from=front /front/dist ./src/main/resources/static
RUN mvn -q -B package -DskipTests

# Runs on Java 25: on 21, a few hundred visitors sending data very slowly block everyone else (virtual threads get stuck while waiting)
FROM eclipse-temurin:25-jre-alpine
RUN adduser -D lembra
USER lembra
COPY --from=back /back/target/lembra-*.jar /app.jar
EXPOSE 8080
ENV JAVA_TOOL_OPTIONS=-XX:MaxRAMPercentage=75
ENTRYPOINT ["java", "-jar", "/app.jar"]
