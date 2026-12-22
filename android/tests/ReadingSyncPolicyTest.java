package de.simonbl.silbengenerator;

import java.net.InetAddress;

/** Address checks need no Android runtime or network access. */
public final class ReadingSyncPolicyTest {
    private static void endpoint(boolean allowed, String value) {
        if ((ReadingSyncPolicy.endpoint(value) != null) != allowed) throw new AssertionError("Endpoint policy mismatch");
    }
    private static void address(boolean allowed, int... values) throws Exception {
        byte[] bytes = new byte[values.length];
        for (int i = 0; i < values.length; i++) bytes[i] = (byte) values[i];
        if (ReadingSyncPolicy.localAddress(InetAddress.getByAddress(bytes)) != allowed) throw new AssertionError("Address policy mismatch");
    }
    public static void main(String[] args) throws Exception {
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
        System.out.println("Local reading-sync endpoint and resolved-address policy passed.");
    }
}
