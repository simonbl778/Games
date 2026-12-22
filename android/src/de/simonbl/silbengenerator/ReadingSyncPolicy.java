package de.simonbl.silbengenerator;

import java.net.InetAddress;
import java.net.URI;

/** Local endpoint syntax is checked without resolving any DNS name. */
final class ReadingSyncPolicy {
    static URI endpoint(String input) {
        try {
            if (input == null || input.length() > 512 || !input.equals(input.trim())) return null;
            URI value = new URI(input);
            String host = value.getHost();
            String path = value.getRawPath();
            int port = value.getPort();
            if (!"https".equalsIgnoreCase(value.getScheme()) || host == null
                    || value.getRawUserInfo() != null || value.getRawQuery() != null
                    || value.getRawFragment() != null || value.getRawAuthority().contains("%")
                    || value.getRawAuthority().endsWith(":")
                    || (port != -1 && (port < 1 || port > 65535))
                    || (path != null && !path.isEmpty() && !"/".equals(path))) return null;
            if (host.startsWith("[") && host.endsWith("]")) host = host.substring(1, host.length() - 1);
            if (host.indexOf(':') >= 0) {
                // This grammar cannot name a DNS host or include an IPv6 scope.
                if (!host.matches("[0-9a-fA-F:]+") || !localAddress(InetAddress.getByName(host))) return null;
            } else if (host.matches("[0-9.]+")) {
                String[] parts = host.split("\\.", -1);
                if (parts.length != 4) return null;
                byte[] bytes = new byte[4];
                for (int i = 0; i < 4; i++) {
                    if (!parts[i].matches("0|[1-9][0-9]{0,2}")) return null;
                    int number = Integer.parseInt(parts[i]);
                    if (number > 255) return null;
                    bytes[i] = (byte) number;
                }
                if (!localAddress(InetAddress.getByAddress(bytes))) return null;
            } else {
                String[] labels = host.split("\\.", -1);
                if (labels.length < 2 || !"local".equalsIgnoreCase(labels[labels.length - 1]) || host.length() > 253) return null;
                for (String label : labels) {
                    if (!label.matches("[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?")) return null;
                }
            }
            return value;
        } catch (Exception invalid) { return null; }
    }

    static boolean localAddress(InetAddress address) {
        if (address == null) return false;
        byte[] bytes = address.getAddress();
        int first = bytes[0] & 255;
        int second = bytes[1] & 255;
        if (bytes.length == 4) {
            return first == 10 || (first == 172 && second >= 16 && second <= 31)
                || (first == 192 && second == 168) || (first == 169 && second == 254);
        }
        return bytes.length == 16 && ((first & 254) == 252 || (first == 254 && (second & 192) == 128));
    }
}
