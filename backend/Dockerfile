FROM eclipse-temurin:17-jre-noble
WORKDIR /app
RUN mkdir -p /app/logs && chown 10001:10001 /app/logs
COPY --chown=10001:10001 target/securetech-*.jar app.jar
USER 10001:10001
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
