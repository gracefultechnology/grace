package technology.graceful.companion;

import static org.junit.Assert.assertEquals;

import java.nio.charset.StandardCharsets;
import org.junit.Test;

public class GraceArgon2idTest {
    private static String toHex(byte[] bytes) {
        StringBuilder sb = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) {
            sb.append(String.format("%02x", b));
        }
        return sb.toString();
    }

    private static byte[] repeatByte(int value, int length) {
        byte[] out = new byte[length];
        for (int i = 0; i < length; i++) {
            out[i] = (byte) value;
        }
        return out;
    }

    private static byte[] fromHex(String hex) {
        int len = hex.length();
        byte[] out = new byte[len / 2];
        for (int i = 0; i < len; i += 2) {
            out[i / 2] = (byte) ((Character.digit(hex.charAt(i), 16) << 4)
                    + Character.digit(hex.charAt(i + 1), 16));
        }
        return out;
    }

    @Test
    public void matchesRfc9106Section53Argon2idVector() {
        byte[] tag = GraceArgon2id.derive(
                repeatByte(0x01, 32),
                repeatByte(0x02, 16),
                32,
                3,
                4,
                32,
                repeatByte(0x03, 8),
                repeatByte(0x04, 12)
        );
        assertEquals(
                "0d640df58d78766c08c037a34a8b53c9d01ef0452d75b65eb52520e96b01e659",
                toHex(tag)
        );
    }

    @Test
    public void matchesNodeArgon2idMultiLaneVector() {
        byte[] tag = GraceArgon2id.derive(
                "grace-test-passphrase".getBytes(StandardCharsets.UTF_8),
                fromHex("0102030405060708090a0b0c0d0e0f10"),
                64,
                3,
                2,
                32
        );
        assertEquals(
                "2e0bebc15c185e1e6003116c7bcf87a9e1272d5d635f1c998d687f438b621127",
                toHex(tag)
        );
    }

    @Test
    public void matchesGraceMobileFloorProfileVector() {
        byte[] tag = GraceArgon2id.derive(
                "grace-caregiver-passphrase".getBytes(StandardCharsets.UTF_8),
                fromHex("00112233445566778899aabbccddeeff"),
                65536,
                3,
                1,
                32
        );
        assertEquals(
                "1d92d0bcc59b79b98e624a74b8ef93e080e9aa193921b3f5f7b3be525b3c592a",
                toHex(tag)
        );
    }

    @Test(expected = IllegalArgumentException.class)
    public void rejectsShortSalt() {
        GraceArgon2id.derive(
                "pass".getBytes(StandardCharsets.UTF_8),
                new byte[4],
                64,
                3,
                1,
                32
        );
    }
}
