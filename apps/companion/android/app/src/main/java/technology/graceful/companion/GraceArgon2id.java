package technology.graceful.companion;

import java.io.ByteArrayOutputStream;
import java.util.Arrays;

public final class GraceArgon2id {
    private static final int ARGON2_VERSION = 0x13;
    private static final int ARGON2ID_TYPE = 2;
    private static final int SYNC_POINTS = 4;
    private static final int QWORDS_IN_BLOCK = 128;
    private static final int BLOCK_BYTE_SIZE = 1024;
    private static final int BLAKE2B_OUT_MAX = 64;

    private static final long[] BLAKE2B_IV = {
        0x6a09e667f3bcc908L, 0xbb67ae8584caa73bL,
        0x3c6ef372fe94f82bL, 0xa54ff53a5f1d36f1L,
        0x510e527fade682d1L, 0x9b05688c2b3e6c1fL,
        0x1f83d9abfb41bd6bL, 0x5be0cd19137e2179L
    };

    private static final byte[][] BLAKE2B_SIGMA = {
        {0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15},
        {14, 10, 4, 8, 9, 15, 13, 6, 1, 12, 0, 2, 11, 7, 5, 3},
        {11, 8, 12, 0, 5, 2, 15, 13, 10, 14, 3, 6, 7, 1, 9, 4},
        {7, 9, 3, 1, 13, 12, 11, 14, 2, 6, 5, 10, 4, 0, 15, 8},
        {9, 0, 5, 7, 2, 4, 10, 15, 14, 1, 11, 12, 6, 8, 3, 13},
        {2, 12, 6, 10, 0, 11, 8, 3, 4, 13, 7, 5, 15, 14, 1, 9},
        {12, 5, 1, 15, 14, 13, 4, 10, 0, 7, 6, 3, 9, 2, 8, 11},
        {13, 11, 7, 14, 12, 1, 3, 9, 5, 0, 15, 4, 8, 6, 2, 10},
        {6, 15, 14, 9, 11, 3, 0, 8, 12, 2, 13, 7, 1, 4, 10, 5},
        {10, 2, 8, 4, 7, 6, 1, 5, 15, 11, 9, 14, 3, 12, 13, 0},
        {0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15},
        {14, 10, 4, 8, 9, 15, 13, 6, 1, 12, 0, 2, 11, 7, 5, 3}
    };

    private GraceArgon2id() {}

    public static byte[] derive(
            byte[] password,
            byte[] salt,
            int memoryKiB,
            int iterations,
            int parallelism,
            int hashLength
    ) {
        return derive(password, salt, memoryKiB, iterations, parallelism, hashLength, new byte[0], new byte[0]);
    }

    public static byte[] derive(
            byte[] password,
            byte[] salt,
            int memoryKiB,
            int iterations,
            int parallelism,
            int hashLength,
            byte[] secret,
            byte[] associatedData
    ) {
        if (password == null || salt == null) {
            throw new IllegalArgumentException("password and salt are required");
        }
        if (parallelism < 1 || parallelism > 0x00FFFFFF) {
            throw new IllegalArgumentException("parallelism must be >= 1");
        }
        if (iterations < 1) {
            throw new IllegalArgumentException("iterations must be >= 1");
        }
        if (hashLength < 4) {
            throw new IllegalArgumentException("hashLength must be >= 4");
        }
        if (salt.length < 8) {
            throw new IllegalArgumentException("salt must be at least 8 bytes");
        }
        if (memoryKiB < 8 * parallelism) {
            throw new IllegalArgumentException("memoryKiB must be at least 8 * parallelism");
        }

        byte[] keySecret = secret != null ? secret : new byte[0];
        byte[] ad = associatedData != null ? associatedData : new byte[0];

        int lanes = parallelism;
        int segmentLength = memoryKiB / (lanes * SYNC_POINTS);
        int laneLength = segmentLength * SYNC_POINTS;
        int memoryBlocks = laneLength * lanes;

        byte[] h0 = computeInitialHash(password, salt, keySecret, ad, memoryKiB, iterations, lanes, hashLength);
        long[] memory = new long[memoryBlocks * QWORDS_IN_BLOCK];

        try {
            byte[] seed = new byte[BLAKE2B_OUT_MAX + 8];
            System.arraycopy(h0, 0, seed, 0, BLAKE2B_OUT_MAX);
            for (int lane = 0; lane < lanes; lane++) {
                int laneBase = lane * laneLength * QWORDS_IN_BLOCK;
                putLE32(seed, BLAKE2B_OUT_MAX, 0);
                putLE32(seed, BLAKE2B_OUT_MAX + 4, lane);
                loadBlock(blake2bLong(seed, BLOCK_BYTE_SIZE), memory, laneBase);

                putLE32(seed, BLAKE2B_OUT_MAX, 1);
                putLE32(seed, BLAKE2B_OUT_MAX + 4, lane);
                loadBlock(blake2bLong(seed, BLOCK_BYTE_SIZE), memory, laneBase + QWORDS_IN_BLOCK);
            }

            long[] tmpR = new long[QWORDS_IN_BLOCK];
            long[] tmpQ = new long[QWORDS_IN_BLOCK];
            long[] zeroBlock = new long[QWORDS_IN_BLOCK];
            long[] inputBlock = new long[QWORDS_IN_BLOCK];
            long[] addressBlock = new long[QWORDS_IN_BLOCK];
            long[] scratchBlock = new long[QWORDS_IN_BLOCK];

            for (int pass = 0; pass < iterations; pass++) {
                for (int slice = 0; slice < SYNC_POINTS; slice++) {
                    boolean dataIndependent = (pass == 0 && slice < 2);
                    for (int lane = 0; lane < lanes; lane++) {
                        long addressCounter = 0L;
                        if (dataIndependent) {
                            Arrays.fill(inputBlock, 0L);
                            inputBlock[0] = pass;
                            inputBlock[1] = lane;
                            inputBlock[2] = slice;
                            inputBlock[3] = memoryBlocks;
                            inputBlock[4] = iterations;
                            inputBlock[5] = ARGON2ID_TYPE;
                        }

                        int startingIndex = (pass == 0 && slice == 0) ? 2 : 0;
                        if (dataIndependent && pass == 0 && slice == 0) {
                            addressCounter++;
                            inputBlock[6] = addressCounter;
                            generateAddressBlock(zeroBlock, inputBlock, scratchBlock, addressBlock, tmpR, tmpQ);
                        }

                        int laneOffset = lane * laneLength;
                        int currPos = slice * segmentLength + startingIndex;
                        int prevPos = (currPos == 0) ? (laneLength - 1) : (currPos - 1);

                        for (int index = startingIndex; index < segmentLength; index++) {
                            long pseudoRand;
                            if (dataIndependent) {
                                int addrIdx = index % QWORDS_IN_BLOCK;
                                if (addrIdx == 0) {
                                    addressCounter++;
                                    inputBlock[6] = addressCounter;
                                    generateAddressBlock(zeroBlock, inputBlock, scratchBlock, addressBlock, tmpR, tmpQ);
                                }
                                pseudoRand = addressBlock[addrIdx];
                            } else {
                                pseudoRand = memory[(laneOffset + prevPos) * QWORDS_IN_BLOCK];
                            }

                            long j1 = pseudoRand & 0xFFFFFFFFL;
                            long j2 = pseudoRand >>> 32;
                            int refLane = (pass == 0 && slice == 0) ? lane : (int) Long.remainderUnsigned(j2, lanes);

                            int refIndex = indexAlpha(
                                    pass,
                                    slice,
                                    index,
                                    segmentLength,
                                    laneLength,
                                    refLane == lane,
                                    j1
                            );

                            int prevOffset = (laneOffset + prevPos) * QWORDS_IN_BLOCK;
                            int refOffset = (refLane * laneLength + refIndex) * QWORDS_IN_BLOCK;
                            int currOffset = (laneOffset + currPos) * QWORDS_IN_BLOCK;

                            compressBlocks(memory, prevOffset, refOffset, currOffset, pass > 0, tmpR, tmpQ);

                            prevPos = currPos;
                            currPos++;
                        }
                    }
                }
            }

            long[] finalBlock = new long[QWORDS_IN_BLOCK];
            for (int lane = 0; lane < lanes; lane++) {
                int lastBlockOffset = (lane * laneLength + (laneLength - 1)) * QWORDS_IN_BLOCK;
                for (int k = 0; k < QWORDS_IN_BLOCK; k++) {
                    finalBlock[k] ^= memory[lastBlockOffset + k];
                }
            }

            byte[] finalBytes = new byte[BLOCK_BYTE_SIZE];
            for (int k = 0; k < QWORDS_IN_BLOCK; k++) {
                putLE64(finalBytes, k * 8, finalBlock[k]);
            }
            return blake2bLong(finalBytes, hashLength);
        } finally {
            Arrays.fill(memory, 0L);
        }
    }

    private static byte[] computeInitialHash(
            byte[] password,
            byte[] salt,
            byte[] secret,
            byte[] associatedData,
            int memoryKiB,
            int iterations,
            int parallelism,
            int hashLength
    ) {
        ByteArrayOutputStream buf = new ByteArrayOutputStream(
                40 + password.length + salt.length + secret.length + associatedData.length
        );
        writeLE32(buf, parallelism);
        writeLE32(buf, hashLength);
        writeLE32(buf, memoryKiB);
        writeLE32(buf, iterations);
        writeLE32(buf, ARGON2_VERSION);
        writeLE32(buf, ARGON2ID_TYPE);
        writeLE32(buf, password.length);
        buf.write(password, 0, password.length);
        writeLE32(buf, salt.length);
        buf.write(salt, 0, salt.length);
        writeLE32(buf, secret.length);
        buf.write(secret, 0, secret.length);
        writeLE32(buf, associatedData.length);
        buf.write(associatedData, 0, associatedData.length);
        return blake2b(buf.toByteArray(), BLAKE2B_OUT_MAX);
    }

    private static int indexAlpha(
            int pass,
            int slice,
            int index,
            int segmentLength,
            int laneLength,
            boolean sameLane,
            long j1
    ) {
        int referenceAreaSize;
        if (pass == 0) {
            if (slice == 0) {
                referenceAreaSize = index - 1;
            } else if (sameLane) {
                referenceAreaSize = slice * segmentLength + index - 1;
            } else {
                referenceAreaSize = slice * segmentLength - (index == 0 ? 1 : 0);
            }
        } else {
            if (sameLane) {
                referenceAreaSize = laneLength - segmentLength + index - 1;
            } else {
                referenceAreaSize = laneLength - segmentLength - (index == 0 ? 1 : 0);
            }
        }

        long x = (j1 * j1) >>> 32;
        long y = ((referenceAreaSize & 0xFFFFFFFFL) * x) >>> 32;
        int relativePosition = referenceAreaSize - 1 - (int) y;

        int startPosition = (pass != 0 && slice != SYNC_POINTS - 1) ? ((slice + 1) * segmentLength) : 0;
        return (startPosition + relativePosition) % laneLength;
    }

    private static void generateAddressBlock(
            long[] zeroBlock,
            long[] inputBlock,
            long[] scratchBlock,
            long[] addressBlock,
            long[] tmpR,
            long[] tmpQ
    ) {
        fillBlockRaw(zeroBlock, inputBlock, scratchBlock, tmpR, tmpQ);
        fillBlockRaw(zeroBlock, scratchBlock, addressBlock, tmpR, tmpQ);
    }

    private static void fillBlockRaw(long[] x, long[] y, long[] out, long[] tmpR, long[] tmpQ) {
        for (int i = 0; i < QWORDS_IN_BLOCK; i++) {
            long r = x[i] ^ y[i];
            tmpR[i] = r;
            tmpQ[i] = r;
        }
        permuteBlock(tmpQ);
        for (int i = 0; i < QWORDS_IN_BLOCK; i++) {
            out[i] = tmpQ[i] ^ tmpR[i];
        }
    }

    private static void compressBlocks(
            long[] memory,
            int prevOffset,
            int refOffset,
            int dstOffset,
            boolean xorWithDest,
            long[] tmpR,
            long[] tmpQ
    ) {
        for (int i = 0; i < QWORDS_IN_BLOCK; i++) {
            long r = memory[prevOffset + i] ^ memory[refOffset + i];
            tmpR[i] = r;
            tmpQ[i] = r;
        }
        permuteBlock(tmpQ);
        if (xorWithDest) {
            for (int i = 0; i < QWORDS_IN_BLOCK; i++) {
                memory[dstOffset + i] ^= tmpQ[i] ^ tmpR[i];
            }
        } else {
            for (int i = 0; i < QWORDS_IN_BLOCK; i++) {
                memory[dstOffset + i] = tmpQ[i] ^ tmpR[i];
            }
        }
    }

    private static long fBlaMka(long x, long y) {
        long xLo = x & 0xFFFFFFFFL;
        long yLo = y & 0xFFFFFFFFL;
        return x + y + ((xLo * yLo) << 1);
    }

    private static void gb(long[] v, int a, int b, int c, int d) {
        v[a] = fBlaMka(v[a], v[b]);
        v[d] = Long.rotateRight(v[d] ^ v[a], 32);
        v[c] = fBlaMka(v[c], v[d]);
        v[b] = Long.rotateRight(v[b] ^ v[c], 24);
        v[a] = fBlaMka(v[a], v[b]);
        v[d] = Long.rotateRight(v[d] ^ v[a], 16);
        v[c] = fBlaMka(v[c], v[d]);
        v[b] = Long.rotateRight(v[b] ^ v[c], 63);
    }

    private static void blamkaRound(
            long[] v,
            int i0, int i1, int i2, int i3,
            int i4, int i5, int i6, int i7,
            int i8, int i9, int i10, int i11,
            int i12, int i13, int i14, int i15
    ) {
        gb(v, i0, i4, i8, i12);
        gb(v, i1, i5, i9, i13);
        gb(v, i2, i6, i10, i14);
        gb(v, i3, i7, i11, i15);
        gb(v, i0, i5, i10, i15);
        gb(v, i1, i6, i11, i12);
        gb(v, i2, i7, i8, i13);
        gb(v, i3, i4, i9, i14);
    }

    private static void permuteBlock(long[] q) {
        for (int i = 0; i < 8; i++) {
            int base = i * 16;
            blamkaRound(
                    q,
                    base, base + 1, base + 2, base + 3,
                    base + 4, base + 5, base + 6, base + 7,
                    base + 8, base + 9, base + 10, base + 11,
                    base + 12, base + 13, base + 14, base + 15
            );
        }
        for (int i = 0; i < 8; i++) {
            int c = i * 2;
            blamkaRound(
                    q,
                    c, c + 1, c + 16, c + 17,
                    c + 32, c + 33, c + 48, c + 49,
                    c + 64, c + 65, c + 80, c + 81,
                    c + 96, c + 97, c + 112, c + 113
            );
        }
    }

    private static byte[] blake2bLong(byte[] input, int outLen) {
        byte[] prefix = new byte[4 + input.length];
        putLE32(prefix, 0, outLen);
        System.arraycopy(input, 0, prefix, 4, input.length);

        if (outLen <= BLAKE2B_OUT_MAX) {
            return blake2b(prefix, outLen);
        }

        byte[] result = new byte[outLen];
        byte[] v = blake2b(prefix, BLAKE2B_OUT_MAX);
        System.arraycopy(v, 0, result, 0, 32);

        int pos = 32;
        int remaining = outLen - 32;
        while (remaining > BLAKE2B_OUT_MAX) {
            v = blake2b(v, BLAKE2B_OUT_MAX);
            System.arraycopy(v, 0, result, pos, 32);
            pos += 32;
            remaining -= 32;
        }
        byte[] tail = blake2b(v, remaining);
        System.arraycopy(tail, 0, result, pos, remaining);
        return result;
    }

    private static byte[] blake2b(byte[] input, int outLen) {
        long[] h = Arrays.copyOf(BLAKE2B_IV, 8);
        h[0] ^= 0x01010000L ^ (outLen & 0xFFL);

        int totalLen = input.length;
        int offset = 0;
        long t0 = 0L;
        long t1 = 0L;
        byte[] block = new byte[128];

        while (totalLen - offset > 128) {
            System.arraycopy(input, offset, block, 0, 128);
            offset += 128;
            long prevT0 = t0;
            t0 += 128L;
            if (Long.compareUnsigned(t0, prevT0) < 0) {
                t1++;
            }
            blake2bCompress(h, block, t0, t1, false);
        }

        int rem = totalLen - offset;
        Arrays.fill(block, (byte) 0);
        if (rem > 0) {
            System.arraycopy(input, offset, block, 0, rem);
        }
        long prevT0 = t0;
        t0 += rem;
        if (Long.compareUnsigned(t0, prevT0) < 0) {
            t1++;
        }
        blake2bCompress(h, block, t0, t1, true);

        byte[] out = new byte[outLen];
        for (int i = 0; i < outLen; i++) {
            out[i] = (byte) (h[i / 8] >>> ((i % 8) * 8));
        }
        return out;
    }

    private static void blake2bCompress(long[] h, byte[] block, long t0, long t1, boolean isLast) {
        long[] m = new long[16];
        for (int i = 0; i < 16; i++) {
            m[i] = getLE64(block, i * 8);
        }

        long[] v = new long[16];
        System.arraycopy(h, 0, v, 0, 8);
        System.arraycopy(BLAKE2B_IV, 0, v, 8, 8);
        v[12] ^= t0;
        v[13] ^= t1;
        if (isLast) {
            v[14] = ~v[14];
        }

        for (int r = 0; r < 12; r++) {
            byte[] s = BLAKE2B_SIGMA[r];
            blake2bG(v, 0, 4, 8, 12, m[s[0]], m[s[1]]);
            blake2bG(v, 1, 5, 9, 13, m[s[2]], m[s[3]]);
            blake2bG(v, 2, 6, 10, 14, m[s[4]], m[s[5]]);
            blake2bG(v, 3, 7, 11, 15, m[s[6]], m[s[7]]);
            blake2bG(v, 0, 5, 10, 15, m[s[8]], m[s[9]]);
            blake2bG(v, 1, 6, 11, 12, m[s[10]], m[s[11]]);
            blake2bG(v, 2, 7, 8, 13, m[s[12]], m[s[13]]);
            blake2bG(v, 3, 4, 9, 14, m[s[14]], m[s[15]]);
        }

        for (int i = 0; i < 8; i++) {
            h[i] ^= v[i] ^ v[i + 8];
        }
    }

    private static void blake2bG(long[] v, int a, int b, int c, int d, long x, long y) {
        v[a] = v[a] + v[b] + x;
        v[d] = Long.rotateRight(v[d] ^ v[a], 32);
        v[c] = v[c] + v[d];
        v[b] = Long.rotateRight(v[b] ^ v[c], 24);
        v[a] = v[a] + v[b] + y;
        v[d] = Long.rotateRight(v[d] ^ v[a], 16);
        v[c] = v[c] + v[d];
        v[b] = Long.rotateRight(v[b] ^ v[c], 63);
    }

    private static void loadBlock(byte[] data, long[] memory, int offset) {
        for (int i = 0; i < QWORDS_IN_BLOCK; i++) {
            memory[offset + i] = getLE64(data, i * 8);
        }
    }

    private static long getLE64(byte[] buf, int off) {
        return (buf[off] & 0xFFL)
                | ((buf[off + 1] & 0xFFL) << 8)
                | ((buf[off + 2] & 0xFFL) << 16)
                | ((buf[off + 3] & 0xFFL) << 24)
                | ((buf[off + 4] & 0xFFL) << 32)
                | ((buf[off + 5] & 0xFFL) << 40)
                | ((buf[off + 6] & 0xFFL) << 48)
                | ((buf[off + 7] & 0xFFL) << 56);
    }

    private static void putLE32(byte[] buf, int off, int value) {
        buf[off] = (byte) (value & 0xFF);
        buf[off + 1] = (byte) ((value >>> 8) & 0xFF);
        buf[off + 2] = (byte) ((value >>> 16) & 0xFF);
        buf[off + 3] = (byte) ((value >>> 24) & 0xFF);
    }

    private static void putLE64(byte[] buf, int off, long value) {
        buf[off] = (byte) (value & 0xFFL);
        buf[off + 1] = (byte) ((value >>> 8) & 0xFFL);
        buf[off + 2] = (byte) ((value >>> 16) & 0xFFL);
        buf[off + 3] = (byte) ((value >>> 24) & 0xFFL);
        buf[off + 4] = (byte) ((value >>> 32) & 0xFFL);
        buf[off + 5] = (byte) ((value >>> 40) & 0xFFL);
        buf[off + 6] = (byte) ((value >>> 48) & 0xFFL);
        buf[off + 7] = (byte) ((value >>> 56) & 0xFFL);
    }

    private static void writeLE32(ByteArrayOutputStream out, int value) {
        out.write(value & 0xFF);
        out.write((value >>> 8) & 0xFF);
        out.write((value >>> 16) & 0xFF);
        out.write((value >>> 24) & 0xFF);
    }
}
