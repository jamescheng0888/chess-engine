import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;
import java.util.concurrent.Executors;

public final class ChessServer {
    private static final Path ROOT = Path.of(".").toAbsolutePath().normalize();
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
}
