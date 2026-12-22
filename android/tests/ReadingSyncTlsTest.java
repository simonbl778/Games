package de.simonbl.silbengenerator;

import java.io.FileInputStream;
import java.security.MessageDigest;
import java.security.cert.CertificateException;
import java.security.cert.CertificateFactory;
import java.security.cert.X509Certificate;

/** Run with generated valid, unrelated valid, and expired DER test certificates. */
public final class ReadingSyncTlsTest {
    private static X509Certificate certificate(String path) throws Exception {
        try (FileInputStream input = new FileInputStream(path)) {
            return (X509Certificate) CertificateFactory.getInstance("X.509").generateCertificate(input);
        }
    }
    private static String pin(X509Certificate certificate) throws Exception {
        StringBuilder value = new StringBuilder();
        for (byte item : MessageDigest.getInstance("SHA-256").digest(certificate.getEncoded())) {
            value.append(String.format(java.util.Locale.ROOT, "%02x", item & 255));
        }
        return value.toString();
    }
    private static void rejected(ReadingSync.PinnedTrustManager manager, X509Certificate[] chain) throws Exception {
        try { manager.checkServerTrusted(chain, "RSA"); }
        catch (CertificateException expected) {
            if (!manager.rejected) throw new AssertionError("Rejection not classified");
            return;
        }
        throw new AssertionError("Unexpected certificate trust");
    }
    public static void main(String[] args) throws Exception {
        X509Certificate valid = certificate(args[0]);
        X509Certificate unrelated = certificate(args[1]);
        X509Certificate expired = certificate(args[2]);
        ReadingSync.PinnedTrustManager manager = new ReadingSync.PinnedTrustManager(pin(valid));
        manager.checkServerTrusted(new X509Certificate[]{valid}, "RSA");
        if (manager.rejected) throw new AssertionError("Pinned valid self-signed leaf rejected");
        rejected(new ReadingSync.PinnedTrustManager(pin(valid)), new X509Certificate[]{unrelated});
        rejected(new ReadingSync.PinnedTrustManager(pin(expired)), new X509Certificate[]{expired});
        rejected(new ReadingSync.PinnedTrustManager(pin(valid)), new X509Certificate[0]);
        rejected(new ReadingSync.PinnedTrustManager(pin(valid)), null);
        try { manager.checkClientTrusted(new X509Certificate[]{valid}, "RSA"); throw new AssertionError("Client trust enabled"); }
        catch (CertificateException expected) { }
        System.out.println("Pinned local TLS certificate identity and validity checks passed.");
    }
}
