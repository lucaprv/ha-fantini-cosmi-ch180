package io.github.lucaprv.ch180;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/** Richieste HTTP senza dipendenze. Non segue i reindirizzamenti: porterebbero altrove le credenziali. */
final class Http {
    static final int MAX_BYTES = 16 * 1024 * 1024;

    static final class Answer {
        final int status;
        final String body;

        Answer(int status, String body) {
            this.status = status;
            this.body = body;
        }
    }

    private Http() {
    }

    static Answer send(String method, String address, String headers, String body, int timeout) throws IOException {
        URL url = new URL(address);
        String scheme = url.getProtocol();
        if (!"https".equals(scheme) && !"http".equals(scheme)) throw new IOException("scheme");
        HttpURLConnection connection = (HttpURLConnection) url.openConnection();
        try {
            connection.setInstanceFollowRedirects(false);
            connection.setUseCaches(false);
            connection.setConnectTimeout(Math.min(timeout, 15000));
            connection.setReadTimeout(timeout);
            connection.setRequestMethod(method);
            for (String line : headers.split("\n")) {
                int colon = line.indexOf(": ");
                if (colon > 0) connection.setRequestProperty(line.substring(0, colon), line.substring(colon + 2).trim());
            }
            if (body != null) {
                byte[] bytes = body.getBytes("UTF-8");
                connection.setDoOutput(true);
                connection.setFixedLengthStreamingMode(bytes.length);
                OutputStream out = connection.getOutputStream();
                out.write(bytes);
                out.close();
            }
            int status = connection.getResponseCode();
            InputStream in = status >= 400 ? connection.getErrorStream() : connection.getInputStream();
            return new Answer(status, in == null ? "" : new String(read(in), "UTF-8"));
        } finally {
            connection.disconnect();
        }
    }

    static byte[] read(InputStream in) throws IOException {
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buffer = new byte[8192];
            int count;
            while ((count = in.read(buffer)) != -1) {
                out.write(buffer, 0, count);
                if (out.size() > MAX_BYTES) throw new IOException("too large");
            }
            return out.toByteArray();
        } finally {
            in.close();
        }
    }

    /** Testo come stringa JavaScript, sicura anche per U+2028 e U+2029. */
    static String quote(String text) {
        if (text == null) return "null";
        StringBuilder out = new StringBuilder(text.length() + 16).append('"');
        for (int i = 0; i < text.length(); i++) {
            char c = text.charAt(i);
            if (c == '"' || c == '\\') out.append('\\').append(c);
            else if (c < 0x20 || c == '<' || c == 0x2028 || c == 0x2029) out.append(String.format("\\u%04x", (int) c));
            else out.append(c);
        }
        return out.append('"').toString();
    }
}
