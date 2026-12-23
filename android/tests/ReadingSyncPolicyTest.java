package de.simonbl.silbengenerator;

import java.net.InetAddress;
import java.nio.charset.StandardCharsets;
import java.util.Base64;

/** Local address and copy-format checks need no Android runtime or network access. */
public final class ReadingSyncPolicyTest {
    private static void code(String expected, String input) {
        String normalized = ReadingSyncPolicy.normalizeConnectionCode(input);
        if (expected == null ? normalized != null : !expected.equals(normalized)) {
            throw new AssertionError("Connection-code format mismatch");
        }
    }
    private static String repeated(char character, int count) {
        char[] result = new char[count];
        java.util.Arrays.fill(result, character);
        return new String(result);
    }
    private static void connectionCodes() {
        byte[] plain = "synthetic copy-format test".getBytes(StandardCharsets.UTF_8);
        String payload = Base64.getUrlEncoder().withoutPadding().encodeToString(plain);
        code(payload, payload);
        code(payload, "SILBEN1:" + payload);
        code(payload, " \t\r\nSILBEN1:" + payload + " \n\t");
        StringBuilder wrapped = new StringBuilder("S I L B E N 1 :\r\n");
        for (int i = 0; i < payload.length(); i++) wrapped.append(payload.charAt(i)).append(" \t\r\n");
        code(payload, wrapped.toString());
        if (!java.util.Arrays.equals(plain, Base64.getUrlDecoder().decode(
                ReadingSyncPolicy.normalizeConnectionCode(wrapped.toString())))) {
            throw new AssertionError("Copy normalization changed synthetic payload bytes");
        }
        code("_w==", "SILBEN1: _ w = =\r\n");
        code("-_", " - _ ");
        for (String invalid : new String[]{null, "", " \t\r\n", "SILBEN1:", "SILBEN1: \n\t",
                "SILBEN1" + payload, "SILBEN1 " + payload, "SILBEN1:SILBEN1:" + payload,
                "OTHER:" + payload, "silben1:" + payload, "SILBENI:" + payload,
                "$ SILBEN1:" + payload, "simon@pi:~$ SILBEN1:" + payload,
                "\"" + payload + "\"", "'" + payload + "'", "=" + payload,
                payload + "===", payload + "=a", payload + "+", payload + "/", payload + "."}) {
            code(null, invalid);
        }
        for (char rejected : new char[]{'\u0000', '\u000b', '\f', '\u001b', '\u007f',
                '\u00a0', '\u2003', '\u2009', '\u200b', '\ufeff'}) {
            code(null, rejected + payload);
            code(null, "SILBEN1:" + payload.substring(0, 3) + rejected + payload.substring(3));
            code(null, payload + rejected);
        }
        String maximum = "SILBEN1:" + repeated(' ', 8192 - 8 - payload.length()) + payload;
        code(payload, maximum);
        code(null, maximum + " ");
        code(repeated('A', 8192), repeated('A', 8192));
        code(null, repeated('A', 8193));
    }
    private static void endpoint(boolean allowed, String value) {
        if ((ReadingSyncPolicy.endpoint(value) != null) != allowed) throw new AssertionError("Endpoint policy mismatch");
    }
    private static void address(boolean allowed, int... values) throws Exception {
        byte[] bytes = new byte[values.length];
        for (int i = 0; i < values.length; i++) bytes[i] = (byte) values[i];
        if (ReadingSyncPolicy.localAddress(InetAddress.getByAddress(bytes)) != allowed) throw new AssertionError("Address policy mismatch");
    }
    public static void main(String[] args) throws Exception {
        connectionCodes();
        for (String good : new String[]{"https://raspberrypi.local:8765", "https://pi.home.local/", "https://10.0.0.1", "https://172.16.0.1:443/", "https://192.168.1.1", "https://169.254.1.2/", "https://[fd12::2]:8765", "https://[fe80::2]/"}) endpoint(true, good);
        endpoint(false, "https://pi.local:");
        endpoint(false, "https://[fd00::1]:");
        for (String bad : new String[]{null, "", " http://pi.local", "http://pi.local", "https://pi.local/path", "https://pi.local/%2f", "https://pi.local?", "https://pi.local#", "https://user@pi.local", "https://pi.local:0", "https://pi.local:65536", "https://example.com", "https://localhost", "https://local", "https://pi.local.evil", "https://pi..local", "https://pi.local.", "https://-pi.local", "https://pi_.local", "https://pí.local", "https://127.0.0.1", "https://0.0.0.0", "https://8.8.8.8", "https://172.15.255.255", "https://172.32.0.1", "https://192.169.1.1", "https://169.255.0.1", "https://10.1", "https://010.0.0.1", "https://0xa000001", "https://167772161", "https://[::1]", "https://[::]", "https://[2001:4860::1]", "https://[fd00::1%25wlan0]", "https://[::ffff:192.168.1.1]", "https://pi%2elocal", "https://pi.local\\@example.com"}) endpoint(false, bad);
        address(true, 10, 0, 0, 1); address(true, 172, 16, 0, 1); address(true, 172, 31, 255, 254);
        address(true, 192, 168, 0, 1); address(true, 169, 254, 0, 1);
        address(false, 127, 0, 0, 1); address(false, 0, 0, 0, 0); address(false, 100, 64, 0, 1);
        address(false, 172, 15, 255, 255); address(false, 172, 32, 0, 0); address(false, 224, 0, 0, 1);
        address(true, 252, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1);
        address(true, 253, 255, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1);
        address(true, 254, 128, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1);
        address(true, 254, 191, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1);
        address(false, 254, 192, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1);
        address(false, 32, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1);
        address(false, 255, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1);
        if (ReadingSyncPolicy.localAddress(null)) throw new AssertionError("Null address");
        System.out.println("Reading-sync copy formatting and local address policy passed.");
    }
}
