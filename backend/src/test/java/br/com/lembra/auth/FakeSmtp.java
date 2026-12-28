package br.com.lembra.auth;

import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import java.io.BufferedReader;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStreamReader;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Properties;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;

/** A mail server that keeps the messages instead of delivering them. Without TLS. */
class FakeSmtp {
    record Mail(List<String> recipients, MimeMessage message) {
        String text() throws Exception { return ((String) message.getContent()).replace("\r\n", "\n"); }

        /** What comes after "#" in the link. */
        String secret() throws Exception { return text().split("#", 2)[1].split("\\s", 2)[0]; }
    }

    final BlockingQueue<Mail> mails = new LinkedBlockingQueue<>();
    final List<String> commands = new CopyOnWriteArrayList<>();
    /** Accepts connections and never answers. */
    volatile boolean silent;
    private final int port;
    private ServerSocket server;

    FakeSmtp() {
        try {
            server = new ServerSocket(0, 50, InetAddress.getByName("127.0.0.1"));
            port = server.getLocalPort();
            listen(server);
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }

    int port() { return port; }

    void stop() throws IOException { server.close(); }

    void start() throws IOException {
        server = new ServerSocket(port, 50, InetAddress.getByName("127.0.0.1"));
        listen(server);
    }

    Mail next() throws InterruptedException {
        Mail mail = mails.poll(20, TimeUnit.SECONDS);
        if (mail == null) throw new AssertionError("no email arrived");
        return mail;
    }

    private void listen(ServerSocket socket) {
        Thread.startVirtualThread(() -> {
            while (true) {
                try {
                    Socket client = socket.accept();
                    Thread.startVirtualThread(() -> talk(client));
                } catch (IOException e) {
                    return; // stopped
                }
            }
        });
    }

    private void talk(Socket client) {
        try (client; var in = new BufferedReader(new InputStreamReader(client.getInputStream(), StandardCharsets.ISO_8859_1))) {
            if (silent) {
                in.readLine(); // until the client gives up
                return;
            }
            answer(client, "220 fake");
            List<String> recipients = new ArrayList<>();
            for (String line; (line = in.readLine()) != null; ) {
                commands.add(line);
                String command = line.toUpperCase(Locale.ROOT);
                if (command.startsWith("RCPT TO:")) recipients.add(line.substring(9, line.indexOf('>')));
                if (command.equals("DATA")) {
                    answer(client, "354 go on");
                    var data = new StringBuilder();
                    while (!(line = in.readLine()).equals(".")) data.append(line.startsWith(".") ? line.substring(1) : line).append("\r\n");
                    var bytes = new ByteArrayInputStream(data.toString().getBytes(StandardCharsets.ISO_8859_1));
                    mails.add(new Mail(List.copyOf(recipients), new MimeMessage(Session.getInstance(new Properties()), bytes)));
                }
                answer(client, command.equals("QUIT") ? "221 bye" : "250 ok");
            }
        } catch (Exception e) {
            // the client hung up
        }
    }

    private static void answer(Socket client, String line) throws IOException {
        client.getOutputStream().write((line + "\r\n").getBytes(StandardCharsets.US_ASCII));
    }
}
