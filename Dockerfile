# ---- Build stage: Maven + JDK 17 ----
FROM maven:3.9-eclipse-temurin-17 AS build
WORKDIR /app

# Copy the POM first for better layer caching, then the sources
COPY pom.xml .
COPY src ./src

# Build the Spring Boot fat jar (tests are skipped in the image build;
# run them separately with `mvn test`)
RUN mvn -B package -DskipTests

# ---- Runtime stage: JRE 17 only ----
FROM eclipse-temurin:17-jre
WORKDIR /app

# The repackaged Spring Boot jar (target/*.jar matches exactly one file:
# the original is renamed to *.jar.original by the repackage goal)
COPY --from=build /app/target/*.jar app.jar

# Spring Boot automatically picks up ./application.yml from the working
# directory — the k8s backend-config ConfigMap is mounted at /app/application.yml
EXPOSE 8080

ENTRYPOINT ["java", "-jar", "app.jar"]
