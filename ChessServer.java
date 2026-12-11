import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.URI;
import java.net.InetSocketAddress;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Map;
import java.util.concurrent.Executors;

public final class ChessServer {
    private static final Path ROOT = Path.of(".").toAbsolutePath().normalize();
    private static final HttpClient CHESS_COM_CLIENT = HttpClient.newBuilder()
        .connectTimeout(Duration.ofSeconds(15))
        .followRedirects(HttpClient.Redirect.NORMAL)
        .build();
    private static final Map<String, String> TYPES = Map.of(
        ".html", "text/html; charset=utf-8",
        ".css", "text/css; charset=utf-8",
        ".js", "text/javascript; charset=utf-8",
        ".wasm", "application/wasm",
        ".nnue", "application/octet-stream",
        ".md", "text/plain; charset=utf-8"
    );

    public static void main(String[] args) throws IOException {
        int port = listenPort();
        HttpServer server = HttpServer.create(new InetSocketAddress("0.0.0.0", port), 0);
        server.setExecutor(Executors.newFixedThreadPool(4));
        server.createContext("/", ChessServer::serve);
        server.createContext("/api/chesscom/", ChessServer::proxyChessCom);
        server.start();
        System.out.println("Quiet Square is listening on port " + port);
    }

    private static int listenPort() {
        String configuredPort = System.getenv("PORT");
        if (configuredPort == null || configuredPort.isBlank()) return 8000;

        int port;
        try {
            port = Integer.parseInt(configuredPort);
        } catch (NumberFormatException error) {
            throw new IllegalArgumentException("PORT must be a valid TCP port number.", error);
        }
        if (port < 1 || port > 65535) {
            throw new IllegalArgumentException("PORT must be between 1 and 65535.");
        }
        return port;
    }

    private static void serve(HttpExchange exchange) throws IOException {
        try {
            if (!exchange.getRequestMethod().equals("GET") && !exchange.getRequestMethod().equals("HEAD")) {
                exchange.getResponseHeaders().set("Allow", "GET, HEAD");
                exchange.sendResponseHeaders(405, -1);
                return;
            }
            String requestPath = exchange.getRequestURI().getPath();
            if (requestPath.equals("/")) requestPath = "/index.html";
            Path file = ROOT.resolve(requestPath.substring(1)).normalize();
            if (!file.startsWith(ROOT) || !Files.isRegularFile(file)) {
                exchange.sendResponseHeaders(404, -1);
                return;
            }
            String name = file.getFileName().toString();
            int extensionStart = name.lastIndexOf('.');
            String extension = extensionStart < 0 ? "" : name.substring(extensionStart);
            exchange.getResponseHeaders().set("Content-Type", TYPES.getOrDefault(extension, "application/octet-stream"));
            exchange.getResponseHeaders().set("X-Content-Type-Options", "nosniff");
            exchange.getResponseHeaders().set("Cross-Origin-Opener-Policy", "same-origin");
            exchange.getResponseHeaders().set("Cross-Origin-Embedder-Policy", "require-corp");
            exchange.getResponseHeaders().set("Cross-Origin-Resource-Policy", "same-origin");
            long length = Files.size(file);
            exchange.sendResponseHeaders(200, exchange.getRequestMethod().equals("HEAD") ? -1 : length);
            if (!exchange.getRequestMethod().equals("HEAD")) Files.copy(file, exchange.getResponseBody());
        } finally {
            exchange.close();
        }
    }

    private static void proxyChessCom(HttpExchange exchange) throws IOException {
        try {
            if (!exchange.getRequestMethod().equals("GET")) {
                exchange.getResponseHeaders().set("Allow", "GET");
                sendText(exchange, 405, "Only GET requests are supported.");
                return;
            }

            String upstreamPath = exchange.getRequestURI().getRawPath().substring("/api/chesscom".length());
            if (exchange.getRequestURI().getRawQuery() != null ||
                !upstreamPath.matches("^/pub/player/[A-Za-z0-9_-]{1,60}/games/(archives|[0-9]{4}/[0-9]{2})$")) {
                sendText(exchange, 400, "Invalid Chess.com archive path.");
                return;
            }

            HttpResponse<byte[]> response;
            try {
                HttpRequest request = HttpRequest.newBuilder(URI.create("https://api.chess.com" + upstreamPath))
                    .timeout(Duration.ofSeconds(30))
                    .header("Accept", "application/json")
                    .header("User-Agent", "QuietSquare/1.0 public-chess-profile")
                    .GET()
                    .build();
                response = CHESS_COM_CLIENT.send(request, HttpResponse.BodyHandlers.ofByteArray());
            } catch (InterruptedException error) {
                Thread.currentThread().interrupt();
                sendText(exchange, 502, "The Chess.com archive request was interrupted.");
                return;
            } catch (IOException error) {
                sendText(exchange, 502, "Could not reach the Chess.com archive API.");
                return;
            }

            byte[] body = response.body();
            exchange.getResponseHeaders().set(
                "Content-Type",
                response.headers().firstValue("Content-Type").orElse("application/json; charset=utf-8")
            );
            exchange.getResponseHeaders().set("X-Content-Type-Options", "nosniff");
            exchange.sendResponseHeaders(response.statusCode(), body.length);
            exchange.getResponseBody().write(body);
        } finally {
            exchange.close();
        }
    }

    private static void sendText(HttpExchange exchange, int status, String message) throws IOException {
        byte[] body = message.getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().set("Content-Type", "text/plain; charset=utf-8");
        exchange.getResponseHeaders().set("X-Content-Type-Options", "nosniff");
        exchange.sendResponseHeaders(status, body.length);
        exchange.getResponseBody().write(body);
    }
}
