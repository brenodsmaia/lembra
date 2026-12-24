package br.com.lembra.auth;

import jakarta.servlet.http.HttpServletRequest;
import java.net.Inet6Address;
import java.net.InetAddress;
import java.net.UnknownHostException;
import java.util.HexFormat;

/** Where a request comes from, to count attempts. Behind the proxy, Tomcat already replaced the proxy's address (FORWARD_HEADERS). */
final class ClientAddress {
    private ClientAddress() {}

    static String of(HttpServletRequest req) { return group(req.getRemoteAddr()); }

    /** In IPv6 a single customer gets at least a /64 network, so the whole network counts as one address. */
    static String group(String address) {
        if (!address.contains(":")) return address;
        try {
            // With ":" Java only accepts a literal address, so this never looks a name up on the network.
            InetAddress parsed = InetAddress.getByName(address);
            return parsed instanceof Inet6Address ? HexFormat.of().formatHex(parsed.getAddress(), 0, 8) : parsed.getHostAddress();
        } catch (UnknownHostException e) {
            return address;
        }
    }
}
