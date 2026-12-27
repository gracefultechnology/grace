import Foundation

public enum GraceArgon2idError: Error, LocalizedError {
    case invalidParameters(String)

    public var errorDescription: String? {
        switch self {
        case .invalidParameters(let message):
            return message
        }
    }
}

public enum GraceArgon2id {
    private static let argon2Version: UInt32 = 0x13
    private static let argon2idType: UInt32 = 2
    private static let syncPoints = 4
    private static let qwordsInBlock = 128
    private static let blockByteSize = 1024
    private static let blake2bOutMax = 64

    public static func derive(
        password: Data,
        salt: Data,
        memoryKiB: Int,
        iterations: Int,
        parallelism: Int,
        hashLength: Int = 32,
        secret: Data = Data(),
        associatedData: Data = Data()
    ) throws -> Data {
        guard parallelism >= 1 && parallelism <= 0x00FF_FFFF else {
            throw GraceArgon2idError.invalidParameters("parallelism must be >= 1")
        }
        guard iterations >= 1 else {
            throw GraceArgon2idError.invalidParameters("iterations must be >= 1")
        }
        guard hashLength >= 4 else {
            throw GraceArgon2idError.invalidParameters("hashLength must be >= 4")
        }
        guard salt.count >= 8 else {
            throw GraceArgon2idError.invalidParameters("salt must be at least 8 bytes")
        }
        guard memoryKiB >= 8 * parallelism else {
            throw GraceArgon2idError.invalidParameters("memoryKiB must be at least 8 * parallelism")
        }

        let lanes = parallelism
        let segmentLength = memoryKiB / (lanes * syncPoints)
        let laneLength = segmentLength * syncPoints
        let memoryBlocks = laneLength * lanes

        let h0 = computeInitialHash(
            password: password,
            salt: salt,
            secret: secret,
            associatedData: associatedData,
            memoryKiB: memoryKiB,
            iterations: iterations,
            parallelism: lanes,
            hashLength: hashLength
        )

        var memory = [UInt64](repeating: 0, count: memoryBlocks * qwordsInBlock)
        defer {
            memory.withUnsafeMutableBufferPointer { buf in
                buf.initialize(repeating: 0)
            }
        }

        for lane in 0..<lanes {
            let laneBase = lane * laneLength * qwordsInBlock
            var seed0 = h0
            appendLE32(0, to: &seed0)
            appendLE32(UInt32(lane), to: &seed0)
            let block0 = blake2bLong(seed0, outLen: blockByteSize)
            loadBlock(from: block0, into: &memory, offset: laneBase)

            var seed1 = h0
            appendLE32(1, to: &seed1)
            appendLE32(UInt32(lane), to: &seed1)
            let block1 = blake2bLong(seed1, outLen: blockByteSize)
            loadBlock(from: block1, into: &memory, offset: laneBase + qwordsInBlock)
        }

        var tmpR = [UInt64](repeating: 0, count: qwordsInBlock)
        var tmpQ = [UInt64](repeating: 0, count: qwordsInBlock)
        var zeroBlock = [UInt64](repeating: 0, count: qwordsInBlock)
        var inputBlock = [UInt64](repeating: 0, count: qwordsInBlock)
        var addressBlock = [UInt64](repeating: 0, count: qwordsInBlock)
        var scratchBlock = [UInt64](repeating: 0, count: qwordsInBlock)

        for pass in 0..<iterations {
            for slice in 0..<syncPoints {
                let dataIndependent = (pass == 0 && slice < 2)
                for lane in 0..<lanes {
                    var addressCounter: UInt64 = 0
                    if dataIndependent {
                        for k in 0..<qwordsInBlock {
                            inputBlock[k] = 0
                        }
                        inputBlock[0] = UInt64(pass)
                        inputBlock[1] = UInt64(lane)
                        inputBlock[2] = UInt64(slice)
                        inputBlock[3] = UInt64(memoryBlocks)
                        inputBlock[4] = UInt64(iterations)
                        inputBlock[5] = UInt64(argon2idType)
                    }

                    let startingIndex = (pass == 0 && slice == 0) ? 2 : 0
                    if dataIndependent && pass == 0 && slice == 0 {
                        addressCounter += 1
                        inputBlock[6] = addressCounter
                        generateAddressBlock(
                            zeroBlock: &zeroBlock,
                            inputBlock: &inputBlock,
                            scratchBlock: &scratchBlock,
                            addressBlock: &addressBlock,
                            tmpR: &tmpR,
                            tmpQ: &tmpQ
                        )
                    }

                    let laneOffset = lane * laneLength
                    var currPos = slice * segmentLength + startingIndex
                    var prevPos = (currPos == 0) ? (laneLength - 1) : (currPos - 1)

                    for index in startingIndex..<segmentLength {
                        let pseudoRand: UInt64
                        if dataIndependent {
                            let addrIdx = index % qwordsInBlock
                            if addrIdx == 0 {
                                addressCounter += 1
                                inputBlock[6] = addressCounter
                                generateAddressBlock(
                                    zeroBlock: &zeroBlock,
                                    inputBlock: &inputBlock,
                                    scratchBlock: &scratchBlock,
                                    addressBlock: &addressBlock,
                                    tmpR: &tmpR,
                                    tmpQ: &tmpQ
                                )
                            }
                            pseudoRand = addressBlock[addrIdx]
                        } else {
                            pseudoRand = memory[(laneOffset + prevPos) * qwordsInBlock]
                        }

                        let j1 = pseudoRand & 0xFFFF_FFFF
                        let j2 = pseudoRand >> 32
                        let refLane = (pass == 0 && slice == 0) ? lane : Int(j2 % UInt64(lanes))

                        let refIndex = indexAlpha(
                            pass: pass,
                            slice: slice,
                            index: index,
                            segmentLength: segmentLength,
                            laneLength: laneLength,
                            sameLane: refLane == lane,
                            j1: j1
                        )

                        let prevOffset = (laneOffset + prevPos) * qwordsInBlock
                        let refOffset = (refLane * laneLength + refIndex) * qwordsInBlock
                        let currOffset = (laneOffset + currPos) * qwordsInBlock

                        compressBlocks(
                            memory: &memory,
                            prevOffset: prevOffset,
                            refOffset: refOffset,
                            dstOffset: currOffset,
                            xorWithDest: pass > 0,
                            tmpR: &tmpR,
                            tmpQ: &tmpQ
                        )

                        prevPos = currPos
                        currPos += 1
                    }
                }
            }
        }

        var finalBlock = [UInt64](repeating: 0, count: qwordsInBlock)
        for lane in 0..<lanes {
            let lastBlockOffset = (lane * laneLength + (laneLength - 1)) * qwordsInBlock
            for k in 0..<qwordsInBlock {
                finalBlock[k] ^= memory[lastBlockOffset + k]
            }
        }

        var finalBytes = Data(capacity: blockByteSize)
        for word in finalBlock {
            appendLE64(word, to: &finalBytes)
        }
        return blake2bLong(finalBytes, outLen: hashLength)
    }

    private static func computeInitialHash(
        password: Data,
        salt: Data,
        secret: Data,
        associatedData: Data,
        memoryKiB: Int,
        iterations: Int,
        parallelism: Int,
        hashLength: Int
    ) -> Data {
        var buf = Data()
        buf.reserveCapacity(40 + password.count + salt.count + secret.count + associatedData.count)
        appendLE32(UInt32(parallelism), to: &buf)
        appendLE32(UInt32(hashLength), to: &buf)
        appendLE32(UInt32(memoryKiB), to: &buf)
        appendLE32(UInt32(iterations), to: &buf)
        appendLE32(argon2Version, to: &buf)
        appendLE32(argon2idType, to: &buf)
        appendLE32(UInt32(password.count), to: &buf)
        buf.append(password)
        appendLE32(UInt32(salt.count), to: &buf)
        buf.append(salt)
        appendLE32(UInt32(secret.count), to: &buf)
        buf.append(secret)
        appendLE32(UInt32(associatedData.count), to: &buf)
        buf.append(associatedData)
        return blake2b(buf, outLen: blake2bOutMax)
    }

    private static func indexAlpha(
        pass: Int,
        slice: Int,
        index: Int,
        segmentLength: Int,
        laneLength: Int,
        sameLane: Bool,
        j1: UInt64
    ) -> Int {
        let referenceAreaSize: Int
        if pass == 0 {
            if slice == 0 {
                referenceAreaSize = index - 1
            } else if sameLane {
                referenceAreaSize = slice * segmentLength + index - 1
            } else {
                referenceAreaSize = slice * segmentLength - (index == 0 ? 1 : 0)
            }
        } else {
            if sameLane {
                referenceAreaSize = laneLength - segmentLength + index - 1
            } else {
                referenceAreaSize = laneLength - segmentLength - (index == 0 ? 1 : 0)
            }
        }

        let x = (j1 &* j1) >> 32
        let y = (UInt64(referenceAreaSize) &* x) >> 32
        let relativePosition = referenceAreaSize - 1 - Int(y)

        let startPosition: Int
        if pass != 0 && slice != syncPoints - 1 {
            startPosition = (slice + 1) * segmentLength
        } else {
            startPosition = 0
        }

        return (startPosition + relativePosition) % laneLength
    }

    private static func generateAddressBlock(
        zeroBlock: inout [UInt64],
        inputBlock: inout [UInt64],
        scratchBlock: inout [UInt64],
        addressBlock: inout [UInt64],
        tmpR: inout [UInt64],
        tmpQ: inout [UInt64]
    ) {
        fillBlockRaw(x: zeroBlock, y: inputBlock, out: &scratchBlock, tmpR: &tmpR, tmpQ: &tmpQ)
        fillBlockRaw(x: zeroBlock, y: scratchBlock, out: &addressBlock, tmpR: &tmpR, tmpQ: &tmpQ)
    }

    private static func fillBlockRaw(
        x: [UInt64],
        y: [UInt64],
        out: inout [UInt64],
        tmpR: inout [UInt64],
        tmpQ: inout [UInt64]
    ) {
        for i in 0..<qwordsInBlock {
            let r = x[i] ^ y[i]
            tmpR[i] = r
            tmpQ[i] = r
        }
        permuteBlock(&tmpQ)
        for i in 0..<qwordsInBlock {
            out[i] = tmpQ[i] ^ tmpR[i]
        }
    }

    private static func compressBlocks(
        memory: inout [UInt64],
        prevOffset: Int,
        refOffset: Int,
        dstOffset: Int,
        xorWithDest: Bool,
        tmpR: inout [UInt64],
        tmpQ: inout [UInt64]
    ) {
        for i in 0..<qwordsInBlock {
            let r = memory[prevOffset + i] ^ memory[refOffset + i]
            tmpR[i] = r
            tmpQ[i] = r
        }
        permuteBlock(&tmpQ)
        if xorWithDest {
            for i in 0..<qwordsInBlock {
                memory[dstOffset + i] ^= tmpQ[i] ^ tmpR[i]
            }
        } else {
            for i in 0..<qwordsInBlock {
                memory[dstOffset + i] = tmpQ[i] ^ tmpR[i]
            }
        }
    }

    @inline(__always)
    private static func fBlaMka(_ x: UInt64, _ y: UInt64) -> UInt64 {
        let xLo = x & 0xFFFF_FFFF
        let yLo = y & 0xFFFF_FFFF
        return x &+ y &+ ((xLo &* yLo) << 1)
    }

    @inline(__always)
    private static func rotr64(_ x: UInt64, _ n: UInt64) -> UInt64 {
        (x >> n) | (x << (64 - n))
    }

    @inline(__always)
    private static func gb(_ v: inout [UInt64], _ a: Int, _ b: Int, _ c: Int, _ d: Int) {
        v[a] = fBlaMka(v[a], v[b])
        v[d] = rotr64(v[d] ^ v[a], 32)
        v[c] = fBlaMka(v[c], v[d])
        v[b] = rotr64(v[b] ^ v[c], 24)
        v[a] = fBlaMka(v[a], v[b])
        v[d] = rotr64(v[d] ^ v[a], 16)
        v[c] = fBlaMka(v[c], v[d])
        v[b] = rotr64(v[b] ^ v[c], 63)
    }

    @inline(__always)
    private static func blamkaRound(
        _ v: inout [UInt64],
        _ i0: Int, _ i1: Int, _ i2: Int, _ i3: Int,
        _ i4: Int, _ i5: Int, _ i6: Int, _ i7: Int,
        _ i8: Int, _ i9: Int, _ i10: Int, _ i11: Int,
        _ i12: Int, _ i13: Int, _ i14: Int, _ i15: Int
    ) {
        gb(&v, i0, i4, i8, i12)
        gb(&v, i1, i5, i9, i13)
        gb(&v, i2, i6, i10, i14)
        gb(&v, i3, i7, i11, i15)
        gb(&v, i0, i5, i10, i15)
        gb(&v, i1, i6, i11, i12)
        gb(&v, i2, i7, i8, i13)
        gb(&v, i3, i4, i9, i14)
    }

    private static func permuteBlock(_ q: inout [UInt64]) {
        for i in 0..<8 {
            let base = i * 16
            blamkaRound(
                &q,
                base + 0, base + 1, base + 2, base + 3,
                base + 4, base + 5, base + 6, base + 7,
                base + 8, base + 9, base + 10, base + 11,
                base + 12, base + 13, base + 14, base + 15
            )
        }
        for i in 0..<8 {
            let c = i * 2
            blamkaRound(
                &q,
                c + 0, c + 1, c + 16, c + 17,
                c + 32, c + 33, c + 48, c + 49,
                c + 64, c + 65, c + 80, c + 81,
                c + 96, c + 97, c + 112, c + 113
            )
        }
    }

    private static func blake2bLong(_ input: Data, outLen: Int) -> Data {
        var prefix = Data(capacity: 4 + input.count)
        appendLE32(UInt32(outLen), to: &prefix)
        prefix.append(input)

        if outLen <= blake2bOutMax {
            return blake2b(prefix, outLen: outLen)
        }

        var result = Data(capacity: outLen)
        var v = blake2b(prefix, outLen: blake2bOutMax)
        result.append(v.prefix(32))

        var remaining = outLen - 32
        while remaining > blake2bOutMax {
            v = blake2b(v, outLen: blake2bOutMax)
            result.append(v.prefix(32))
            remaining -= 32
        }
        let tail = blake2b(v, outLen: remaining)
        result.append(tail)
        return result
    }

    private static let blake2bIV: [UInt64] = [
        0x6a09_e667_f3bc_c908, 0xbb67_ae85_84ca_a73b,
        0x3c6e_f372_fe94_f82b, 0xa54f_f53a_5f1d_36f1,
        0x510e_527f_ade6_82d1, 0x9b05_688c_2b3e_6c1f,
        0x1f83_d9ab_fb41_bd6b, 0x5be0_cd19_137e_2179,
    ]

    private static let blake2bSigma: [[Int]] = [
        [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
        [14, 10, 4, 8, 9, 15, 13, 6, 1, 12, 0, 2, 11, 7, 5, 3],
        [11, 8, 12, 0, 5, 2, 15, 13, 10, 14, 3, 6, 7, 1, 9, 4],
        [7, 9, 3, 1, 13, 12, 11, 14, 2, 6, 5, 10, 4, 0, 15, 8],
        [9, 0, 5, 7, 2, 4, 10, 15, 14, 1, 11, 12, 6, 8, 3, 13],
        [2, 12, 6, 10, 0, 11, 8, 3, 4, 13, 7, 5, 15, 14, 1, 9],
        [12, 5, 1, 15, 14, 13, 4, 10, 0, 7, 6, 3, 9, 2, 8, 11],
        [13, 11, 7, 14, 12, 1, 3, 9, 5, 0, 15, 4, 8, 6, 2, 10],
        [6, 15, 14, 9, 11, 3, 0, 8, 12, 2, 13, 7, 1, 4, 10, 5],
        [10, 2, 8, 4, 7, 6, 1, 5, 15, 11, 9, 14, 3, 12, 13, 0],
        [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
        [14, 10, 4, 8, 9, 15, 13, 6, 1, 12, 0, 2, 11, 7, 5, 3],
    ]

    private static func blake2b(_ input: Data, outLen: Int) -> Data {
        var h = blake2bIV
        h[0] ^= 0x0101_0000 ^ UInt64(outLen)

        let bytes = [UInt8](input)
        let totalLen = bytes.count
        var offset = 0
        var t0: UInt64 = 0
        var t1: UInt64 = 0
        var block = [UInt8](repeating: 0, count: 128)

        while totalLen - offset > 128 {
            for i in 0..<128 {
                block[i] = bytes[offset + i]
            }
            offset += 128
            let (newT0, overflow) = t0.addingReportingOverflow(128)
            t0 = newT0
            if overflow { t1 &+= 1 }
            blake2bCompress(&h, block: block, t0: t0, t1: t1, isLast: false)
        }

        let rem = totalLen - offset
        for i in 0..<128 {
            block[i] = (i < rem) ? bytes[offset + i] : 0
        }
        let (finalT0, finalOverflow) = t0.addingReportingOverflow(UInt64(rem))
        t0 = finalT0
        if finalOverflow { t1 &+= 1 }
        blake2bCompress(&h, block: block, t0: t0, t1: t1, isLast: true)

        var out = Data(count: outLen)
        for i in 0..<outLen {
            out[i] = UInt8(truncatingIfNeeded: h[i / 8] >> UInt64((i % 8) * 8))
        }
        return out
    }

    private static func blake2bCompress(
        _ h: inout [UInt64],
        block: [UInt8],
        t0: UInt64,
        t1: UInt64,
        isLast: Bool
    ) {
        var m = [UInt64](repeating: 0, count: 16)
        for i in 0..<16 {
            m[i] = readLE64(block, offset: i * 8)
        }

        var v = [UInt64](repeating: 0, count: 16)
        for i in 0..<8 {
            v[i] = h[i]
            v[i + 8] = blake2bIV[i]
        }
        v[12] ^= t0
        v[13] ^= t1
        if isLast {
            v[14] = ~v[14]
        }

        @inline(__always)
        func g(_ a: Int, _ b: Int, _ c: Int, _ d: Int, _ x: UInt64, _ y: UInt64) {
            v[a] = v[a] &+ v[b] &+ x
            v[d] = rotr64(v[d] ^ v[a], 32)
            v[c] = v[c] &+ v[d]
            v[b] = rotr64(v[b] ^ v[c], 24)
            v[a] = v[a] &+ v[b] &+ y
            v[d] = rotr64(v[d] ^ v[a], 16)
            v[c] = v[c] &+ v[d]
            v[b] = rotr64(v[b] ^ v[c], 63)
        }

        for r in 0..<12 {
            let s = blake2bSigma[r]
            g(0, 4, 8, 12, m[s[0]], m[s[1]])
            g(1, 5, 9, 13, m[s[2]], m[s[3]])
            g(2, 6, 10, 14, m[s[4]], m[s[5]])
            g(3, 7, 11, 15, m[s[6]], m[s[7]])
            g(0, 5, 10, 15, m[s[8]], m[s[9]])
            g(1, 6, 11, 12, m[s[10]], m[s[11]])
            g(2, 7, 8, 13, m[s[12]], m[s[13]])
            g(3, 4, 9, 14, m[s[14]], m[s[15]])
        }

        for i in 0..<8 {
            h[i] ^= v[i] ^ v[i + 8]
        }
    }

    @inline(__always)
    private static func readLE64(_ bytes: [UInt8], offset b: Int) -> UInt64 {
        var v = UInt64(bytes[b])
        v |= UInt64(bytes[b + 1]) << 8
        v |= UInt64(bytes[b + 2]) << 16
        v |= UInt64(bytes[b + 3]) << 24
        v |= UInt64(bytes[b + 4]) << 32
        v |= UInt64(bytes[b + 5]) << 40
        v |= UInt64(bytes[b + 6]) << 48
        v |= UInt64(bytes[b + 7]) << 56
        return v
    }

    private static func loadBlock(from data: Data, into memory: inout [UInt64], offset: Int) {
        let bytes = [UInt8](data)
        for i in 0..<qwordsInBlock {
            memory[offset + i] = readLE64(bytes, offset: i * 8)
        }
    }

    private static func appendLE32(_ value: UInt32, to data: inout Data) {
        var le = value.littleEndian
        withUnsafeBytes(of: &le) { data.append(contentsOf: $0) }
    }

    private static func appendLE64(_ value: UInt64, to data: inout Data) {
        var le = value.littleEndian
        withUnsafeBytes(of: &le) { data.append(contentsOf: $0) }
    }
}
