FROM eclipse-temurin:17-jdk

WORKDIR /app
COPY . .

EXPOSE 8000
CMD ["java", "--add-modules", "jdk.httpserver", "ChessServer.java"]
