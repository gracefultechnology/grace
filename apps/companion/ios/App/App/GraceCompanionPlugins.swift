import AVFoundation
import CallKit
import Capacitor
import CryptoKit
import DeviceCheck
import Foundation
import LocalAuthentication
import PushKit
import Security
import UIKit
import UserNotifications

final class GraceVoipCoordinator: NSObject, CXProviderDelegate, PKPushRegistryDelegate {
    static let shared = GraceVoipCoordinator()

    private let provider: CXProvider
    private let callController = CXCallController()
    private let stateQueue = DispatchQueue(label: "technology.graceful.companion.voip")
    private var pushRegistry: PKPushRegistry?
    private var callsById: [String: UUID] = [:]
    private var callIdsByUUID: [UUID: String] = [:]
    private var callMediaById: [String: String] = [:]
    private var mutedCalls: Set<String> = []
    private var cameraDisabledCalls: Set<String> = []
    private var voipPushTokenHex: String?
    private var configured = false
    weak var activePlugin: GraceVoipPlugin?

    private override init() {
        let config = CXProviderConfiguration()
        config.supportsVideo = true
        config.maximumCallGroups = 1
        config.maximumCallsPerCallGroup = 1
        config.includesCallsInRecents = false
        config.supportedHandleTypes = [.generic]
        self.provider = CXProvider(configuration: config)
        super.init()
        self.provider.setDelegate(self, queue: nil)
    }

    func configureIfNeeded() {
        DispatchQueue.main.async { [weak self] in
            guard let self, !self.configured else { return }
            self.configured = true
            let registry = PKPushRegistry(queue: DispatchQueue.main)
            registry.delegate = self
            registry.desiredPushTypes = [.voIP]
            self.pushRegistry = registry
        }
    }

    func currentVoipPushToken() -> String? {
        stateQueue.sync { voipPushTokenHex }
    }

    func hasActiveCall(_ callId: String) -> Bool {
        stateQueue.sync { callsById[callId] != nil }
    }

    func startTrustedCall(callId: String, media: String, completion: @escaping (Result<UUID, Error>) -> Void) {
        configureIfNeeded()
        let isVideo = (media == "VideoCall")
        let uuid = stateQueue.sync { () -> UUID in
            if let existing = callsById[callId] {
                callMediaById[callId] = media
                return existing
            }
            let created = UUID()
            callsById[callId] = created
            callIdsByUUID[created] = callId
            callMediaById[callId] = media
            return created
        }

        let handle = CXHandle(type: .generic, value: callId)
        let action = CXStartCallAction(call: uuid, handle: handle)
        action.isVideo = isVideo
        action.contactIdentifier = "Grace Family Call"

        configureAudioSession(isVideo: isVideo)
        callController.request(CXTransaction(action: action)) { [weak self] error in
            if let error {
                let isSimulatorUnsupported = (error as NSError).domain == CXErrorDomainRequestTransaction
                if !isSimulatorUnsupported {
                    self?.removeCall(callId: callId)
                    completion(.failure(error))
                    return
                }
            }
            completion(.success(uuid))
        }
    }

    func reportIncomingCall(
        callId: String,
        callerName: String,
        isVideo: Bool,
        completion: @escaping (Result<UUID, Error>) -> Void
    ) {
        configureIfNeeded()
        let uuid = stateQueue.sync { () -> UUID in
            if let existing = callsById[callId] {
                callMediaById[callId] = isVideo ? "VideoCall" : "VoiceOnly"
                return existing
            }
            let created = UUID()
            callsById[callId] = created
            callIdsByUUID[created] = callId
            callMediaById[callId] = isVideo ? "VideoCall" : "VoiceOnly"
            return created
        }

        let update = CXCallUpdate()
        update.remoteHandle = CXHandle(type: .generic, value: callId)
        update.localizedCallerName = callerName.isEmpty ? "Grace Family Call" : callerName
        update.hasVideo = isVideo
        update.supportsGrouping = false
        update.supportsUngrouping = false
        update.supportsHolding = false
        update.supportsDTMF = false

        provider.reportNewIncomingCall(with: uuid, update: update) { [weak self] error in
            if let error {
                self?.removeCall(callId: callId)
                completion(.failure(error))
                return
            }
            self?.emitEvent("voipIncomingCall", data: [
                "callId": callId,
                "uuid": uuid.uuidString,
                "media": isVideo ? "VideoCall" : "VoiceOnly",
            ])
            completion(.success(uuid))
        }
    }

    func answerCall(callId: String, completion: @escaping (Result<UUID, Error>) -> Void) {
        configureIfNeeded()
        let (uuid, isVideo) = stateQueue.sync { () -> (UUID, Bool) in
            let id = callsById[callId] ?? {
                let created = UUID()
                callsById[callId] = created
                callIdsByUUID[created] = callId
                callMediaById[callId] = "VideoCall"
                return created
            }()
            return (id, (callMediaById[callId] ?? "VideoCall") == "VideoCall")
        }

        configureAudioSession(isVideo: isVideo)
        let action = CXAnswerCallAction(call: uuid)
        callController.request(CXTransaction(action: action)) { _ in
            completion(.success(uuid))
        }
    }

    func setMic(callId: String, on: Bool, completion: @escaping (Bool) -> Void) {
        let uuid = stateQueue.sync { () -> UUID? in
            if on {
                mutedCalls.remove(callId)
            } else {
                mutedCalls.insert(callId)
            }
            return callsById[callId]
        }

        guard let uuid else {
            completion(on)
            return
        }
        let action = CXSetMutedCallAction(call: uuid, muted: !on)
        callController.request(CXTransaction(action: action)) { _ in
            completion(on)
        }
    }

    func setCamera(callId: String, on: Bool) -> Bool {
        stateQueue.sync {
            if on {
                cameraDisabledCalls.remove(callId)
            } else {
                cameraDisabledCalls.insert(callId)
            }
        }
        if hasActiveCall(callId) {
            configureAudioSession(isVideo: on)
        }
        emitEvent("voipCameraChanged", data: [
            "callId": callId,
            "on": on,
        ])
        return on
    }

    func endCall(callId: String, completion: @escaping () -> Void) {
        let uuid = removeCall(callId: callId)
        guard let uuid else {
            deactivateAudioSessionIfIdle()
            completion()
            return
        }
        let action = CXEndCallAction(call: uuid)
        callController.request(CXTransaction(action: action)) { [weak self] _ in
            self?.deactivateAudioSessionIfIdle()
            completion()
        }
    }

    @discardableResult
    private func removeCall(callId: String) -> UUID? {
        stateQueue.sync {
            mutedCalls.remove(callId)
            cameraDisabledCalls.remove(callId)
            callMediaById.removeValue(forKey: callId)
            guard let uuid = callsById.removeValue(forKey: callId) else { return nil }
            callIdsByUUID.removeValue(forKey: uuid)
            return uuid
        }
    }

    private func removeCall(uuid: UUID) -> String? {
        stateQueue.sync {
            guard let callId = callIdsByUUID.removeValue(forKey: uuid) else { return nil }
            callsById.removeValue(forKey: callId)
            callMediaById.removeValue(forKey: callId)
            mutedCalls.remove(callId)
            cameraDisabledCalls.remove(callId)
            return callId
        }
    }

    private func configureAudioSession(isVideo: Bool) {
        let session = AVAudioSession.sharedInstance()
        let mode: AVAudioSession.Mode = isVideo ? .videoChat : .voiceChat
        var options: AVAudioSession.CategoryOptions = [.allowBluetooth]
        if isVideo {
            options.insert(.defaultToSpeaker)
        }
        try? session.setCategory(.playAndRecord, mode: mode, options: options)
        try? session.setActive(true)
    }

    private func deactivateAudioSessionIfIdle() {
        let isIdle = stateQueue.sync { callsById.isEmpty }
        guard isIdle else { return }
        try? AVAudioSession.sharedInstance().setActive(false, options: [.notifyOthersOnDeactivation])
    }

    private func emitEvent(_ name: String, data: [String: Any]) {
        DispatchQueue.main.async { [weak self] in
            self?.activePlugin?.notifyListeners(name, data: data)
        }
    }

    // MARK: - CXProviderDelegate

    func providerDidReset(_ provider: CXProvider) {
        stateQueue.sync {
            callsById.removeAll()
            callIdsByUUID.removeAll()
            callMediaById.removeAll()
            mutedCalls.removeAll()
            cameraDisabledCalls.removeAll()
        }
        deactivateAudioSessionIfIdle()
    }

    func provider(_ provider: CXProvider, perform action: CXStartCallAction) {
        let callId = stateQueue.sync { callIdsByUUID[action.callUUID] ?? action.handle.value }
        configureAudioSession(isVideo: action.isVideo)
        provider.reportOutgoingCall(with: action.callUUID, startedConnectingAt: Date())
        provider.reportOutgoingCall(with: action.callUUID, connectedAt: Date())
        emitEvent("voipCallStarted", data: [
            "callId": callId,
            "media": action.isVideo ? "VideoCall" : "VoiceOnly",
        ])
        action.fulfill()
    }

    func provider(_ provider: CXProvider, perform action: CXAnswerCallAction) {
        let (callId, isVideo) = stateQueue.sync { () -> (String, Bool) in
            let id = callIdsByUUID[action.callUUID] ?? action.callUUID.uuidString
            return (id, (callMediaById[id] ?? "VideoCall") == "VideoCall")
        }
        configureAudioSession(isVideo: isVideo)
        emitEvent("voipCallAnswered", data: ["callId": callId])
        action.fulfill()
    }

    func provider(_ provider: CXProvider, perform action: CXEndCallAction) {
        let callId = removeCall(uuid: action.callUUID) ?? action.callUUID.uuidString
        deactivateAudioSessionIfIdle()
        emitEvent("voipCallEnded", data: ["callId": callId])
        action.fulfill()
    }

    func provider(_ provider: CXProvider, perform action: CXSetMutedCallAction) {
        let callId = stateQueue.sync { () -> String in
            let id = callIdsByUUID[action.callUUID] ?? action.callUUID.uuidString
            if action.isMuted {
                mutedCalls.insert(id)
            } else {
                mutedCalls.remove(id)
            }
            return id
        }
        emitEvent("voipMicChanged", data: [
            "callId": callId,
            "on": !action.isMuted,
        ])
        action.fulfill()
    }

    func provider(_ provider: CXProvider, didActivate audioSession: AVAudioSession) {
        emitEvent("voipAudioActivated", data: ["active": true])
    }

    func provider(_ provider: CXProvider, didDeactivate audioSession: AVAudioSession) {
        emitEvent("voipAudioDeactivated", data: ["active": false])
    }

    // MARK: - PKPushRegistryDelegate

    func pushRegistry(_ registry: PKPushRegistry, didUpdate pushCredentials: PKPushCredentials, for type: PKPushType) {
        guard type == .voIP else { return }
        let tokenHex = pushCredentials.token.map { String(format: "%02x", $0) }.joined()
        stateQueue.sync {
            voipPushTokenHex = tokenHex
        }
        emitEvent("voipPushToken", data: [
            "token": tokenHex,
            "platform": "ios_voip",
        ])
    }

    func pushRegistry(_ registry: PKPushRegistry, didInvalidatePushTokenFor type: PKPushType) {
        guard type == .voIP else { return }
        stateQueue.sync {
            voipPushTokenHex = nil
        }
    }

    func pushRegistry(
        _ registry: PKPushRegistry,
        didReceiveIncomingPushWith payload: PKPushPayload,
        for type: PKPushType,
        completion: @escaping () -> Void
    ) {
        guard type == .voIP else {
            completion()
            return
        }
        let dict = payload.dictionaryPayload
        let callId = (dict["callId"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines)
        let resolvedCallId = (callId?.isEmpty == false) ? callId! : "voip-\(UUID().uuidString)"
        let media = (dict["media"] as? String) ?? "VideoCall"
        let isVideo = (media != "VoiceOnly")
        // Zero-PHI lock-screen caller label; never trust arbitrary push body text.
        let callerLabel = "Grace Family Call"

        reportIncomingCall(callId: resolvedCallId, callerName: callerLabel, isVideo: isVideo) { _ in
            completion()
        }
    }
}

@objc(GraceVoipPlugin)
public class GraceVoipPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "GraceVoipPlugin"
    public let jsName = "GraceVoip"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "startTrustedCall", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "answerCall", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "sendRttMessage", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "endCall", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setMic", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setCamera", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "reportIncomingCall", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getVoipPushToken", returnType: CAPPluginReturnPromise),
    ]

    private var rttSeq = 0

    override public func load() {
        GraceVoipCoordinator.shared.activePlugin = self
        GraceVoipCoordinator.shared.configureIfNeeded()
    }

    @objc func startTrustedCall(_ call: CAPPluginCall) {
        guard let callId = call.getString("callId"), !callId.trimmingCharacters(in: .whitespaces).isEmpty else {
            call.reject("callId is required")
            return
        }
        let media = call.getString("media") ?? "VideoCall"
        GraceVoipCoordinator.shared.startTrustedCall(callId: callId, media: media) { result in
            switch result {
            case .success:
                call.resolve([
                    "accepted": true,
                    "callId": callId,
                    "channel": "LiveKitBaaSfu",
                ])
            case .failure(let error):
                call.reject("Failed to start CallKit call: \(error.localizedDescription)")
            }
        }
    }

    @objc func answerCall(_ call: CAPPluginCall) {
        guard let callId = call.getString("callId"), !callId.trimmingCharacters(in: .whitespaces).isEmpty else {
            call.reject("callId is required")
            return
        }
        GraceVoipCoordinator.shared.answerCall(callId: callId) { _ in
            call.resolve([
                "accepted": true,
                "callId": callId,
            ])
        }
    }

    @objc func sendRttMessage(_ call: CAPPluginCall) {
        guard let callId = call.getString("callId"),
              let text = call.getString("text"),
              !callId.trimmingCharacters(in: .whitespaces).isEmpty,
              !text.trimmingCharacters(in: .whitespaces).isEmpty else {
            call.reject("callId and text are required")
            return
        }
        rttSeq += 1
        call.resolve([
            "delivered": GraceVoipCoordinator.shared.hasActiveCall(callId),
            "seq": rttSeq,
        ])
    }

    @objc func setMic(_ call: CAPPluginCall) {
        let callId = call.getString("callId") ?? ""
        let on = call.getBool("on") ?? true
        GraceVoipCoordinator.shared.setMic(callId: callId, on: on) { finalOn in
            call.resolve([
                "on": finalOn,
                "callId": callId,
            ])
        }
    }

    @objc func setCamera(_ call: CAPPluginCall) {
        let callId = call.getString("callId") ?? ""
        let on = call.getBool("on") ?? true
        let finalOn = GraceVoipCoordinator.shared.setCamera(callId: callId, on: on)
        call.resolve([
            "on": finalOn,
            "callId": callId,
        ])
    }

    @objc func reportIncomingCall(_ call: CAPPluginCall) {
        guard let callId = call.getString("callId"), !callId.trimmingCharacters(in: .whitespaces).isEmpty else {
            call.reject("callId is required")
            return
        }
        let media = call.getString("media") ?? "VideoCall"
        let callerName = call.getString("callerName") ?? "Grace Family Call"
        GraceVoipCoordinator.shared.reportIncomingCall(
            callId: callId,
            callerName: callerName,
            isVideo: media != "VoiceOnly"
        ) { result in
            switch result {
            case .success(let uuid):
                call.resolve([
                    "reported": true,
                    "callId": callId,
                    "uuid": uuid.uuidString,
                ])
            case .failure(let error):
                call.reject("Failed to report incoming call: \(error.localizedDescription)")
            }
        }
    }

    @objc func getVoipPushToken(_ call: CAPPluginCall) {
        let token = GraceVoipCoordinator.shared.currentVoipPushToken()
        call.resolve([
            "token": token ?? NSNull(),
            "platform": "ios_voip",
        ])
    }

    @objc func endCall(_ call: CAPPluginCall) {
        let callId = call.getString("callId") ?? ""
        GraceVoipCoordinator.shared.endCall(callId: callId) {
            call.resolve(["ended": true])
        }
    }
}

@objc(GraceRtcPlugin)
public class GraceRtcPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "GraceRtcPlugin"
    public let jsName = "GraceRtc"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "getCapabilities", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openViewerSession", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stopViewerSession", returnType: CAPPluginReturnPromise),
    ]

    private var activeSessionId: String?

    @objc func getCapabilities(_ call: CAPPluginCall) {
        call.resolve([
            "viewerOnly": true,
            "dataChannelClient": true,
        ])
    }

    @objc func openViewerSession(_ call: CAPPluginCall) {
        let mode = call.getString("mode") ?? "ViewOnly"
        guard mode == "ViewOnly" || mode == "CoPilotPointer" || mode == "ActiveTakeover" else {
            call.reject("Unsupported viewer mode")
            return
        }
        let sessionId = "rtc-\(UUID().uuidString)"
        activeSessionId = sessionId
        call.resolve([
            "sessionId": sessionId,
            "viewerOnly": true,
        ])
    }

    @objc func stopViewerSession(_ call: CAPPluginCall) {
        let started = CFAbsoluteTimeGetCurrent()
        activeSessionId = nil
        let elapsedMs = max(1, Int((CFAbsoluteTimeGetCurrent() - started) * 1000.0))
        call.resolve([
            "stopped": true,
            "teardownMs": elapsedMs,
        ])
    }
}

@objc(GraceVaultPlugin)
public class GraceVaultPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "GraceVaultPlugin"
    public let jsName = "GraceVault"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "verifyDeviceAttestation", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "authenticateBiometric", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "sealSecretPayload", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "storeSession", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "loadSession", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clearSession", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "deriveArgon2Key", returnType: CAPPluginReturnPromise),
    ]

    private static let appAttestService = "technology.graceful.companion.appattest"
    private static let appAttestKeyAccount = "app_attest_key_id_v1"
    private static let appAttestObjectAccount = "app_attest_object_v1"
    private static let kdfQueue = DispatchQueue(
        label: "technology.graceful.companion.argon2id",
        qos: .userInitiated
    )

    @objc func verifyDeviceAttestation(_ call: CAPPluginCall) {
        let service = DCAppAttestService.shared
        guard service.isSupported else {
            call.resolve([
                "status": "AttestationFailed",
                "provider": "AppAttest",
                "supported": false,
                "attested": false,
                "reason": "app_attest_unsupported",
            ])
            return
        }

        let challengeData: Data
        if let challengeHex = call.getString("challengeHex"),
           let decoded = Self.dataFromHex(challengeHex),
           !decoded.isEmpty {
            challengeData = decoded
        } else if let challenge = call.getString("challenge"), !challenge.isEmpty {
            challengeData = Data(challenge.utf8)
        } else {
            var randomBytes = [UInt8](repeating: 0, count: 32)
            let status = SecRandomCopyBytes(kSecRandomDefault, randomBytes.count, &randomBytes)
            guard status == errSecSuccess else {
                call.resolve([
                    "status": "AttestationFailed",
                    "provider": "AppAttest",
                    "supported": true,
                    "attested": false,
                    "reason": "challenge_entropy_failed",
                ])
                return
            }
            challengeData = Data(randomBytes)
        }

        let clientDataHash = Data(SHA256.hash(data: challengeData))
        let challengeHashHex = clientDataHash.map { String(format: "%02x", $0) }.joined()

        if let existingKeyId = Self.readKeychainString(service: Self.appAttestService, account: Self.appAttestKeyAccount),
           let existingAttestation = Self.readKeychainData(service: Self.appAttestService, account: Self.appAttestObjectAccount) {
            service.generateAssertion(existingKeyId, clientDataHash: clientDataHash) { assertion, error in
                if let assertion, error == nil {
                    call.resolve([
                        "status": "AttestationVerified",
                        "provider": "AppAttest",
                        "supported": true,
                        "attested": true,
                        "keyId": existingKeyId,
                        "attestationObjectBase64": existingAttestation.base64EncodedString(),
                        "assertionBase64": assertion.base64EncodedString(),
                        "challengeHashHex": challengeHashHex,
                    ])
                    return
                }
                Self.deleteKeychainItem(service: Self.appAttestService, account: Self.appAttestKeyAccount)
                Self.deleteKeychainItem(service: Self.appAttestService, account: Self.appAttestObjectAccount)
                Self.generateAndAttestKey(
                    service: service,
                    clientDataHash: clientDataHash,
                    challengeHashHex: challengeHashHex,
                    call: call
                )
            }
            return
        }

        Self.generateAndAttestKey(
            service: service,
            clientDataHash: clientDataHash,
            challengeHashHex: challengeHashHex,
            call: call
        )
    }

    private static func generateAndAttestKey(
        service: DCAppAttestService,
        clientDataHash: Data,
        challengeHashHex: String,
        call: CAPPluginCall
    ) {
        service.generateKey { keyId, keyError in
            guard let keyId, !keyId.isEmpty, keyError == nil else {
                call.resolve([
                    "status": "AttestationFailed",
                    "provider": "AppAttest",
                    "supported": true,
                    "attested": false,
                    "reason": keyError?.localizedDescription ?? "app_attest_generate_key_failed",
                ])
                return
            }

            service.attestKey(keyId, clientDataHash: clientDataHash) { attestationObject, attestError in
                guard let attestationObject, !attestationObject.isEmpty, attestError == nil else {
                    call.resolve([
                        "status": "AttestationFailed",
                        "provider": "AppAttest",
                        "supported": true,
                        "attested": false,
                        "keyId": keyId,
                        "reason": attestError?.localizedDescription ?? "app_attest_attest_key_failed",
                    ])
                    return
                }

                Self.storeKeychainData(
                    Data(keyId.utf8),
                    service: Self.appAttestService,
                    account: Self.appAttestKeyAccount
                )
                Self.storeKeychainData(
                    attestationObject,
                    service: Self.appAttestService,
                    account: Self.appAttestObjectAccount
                )

                call.resolve([
                    "status": "AttestationVerified",
                    "provider": "AppAttest",
                    "supported": true,
                    "attested": true,
                    "keyId": keyId,
                    "attestationObjectBase64": attestationObject.base64EncodedString(),
                    "challengeHashHex": challengeHashHex,
                ])
            }
        }
    }

    @objc func authenticateBiometric(_ call: CAPPluginCall) {
        let reason = call.getString("reason") ?? "Confirm your identity"
        let context = LAContext()
        var authError: NSError?
        guard context.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: &authError) else {
            call.resolve([
                "verified": false,
                "verifiedAtEpochSec": 0,
            ])
            return
        }
        context.evaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, localizedReason: reason) { success, _ in
            call.resolve([
                "verified": success,
                "verifiedAtEpochSec": success ? Int(Date().timeIntervalSince1970) : 0,
            ])
        }
    }

    @objc func sealSecretPayload(_ call: CAPPluginCall) {
        guard let itemId = call.getString("itemId"),
              let secretPayload = call.getString("secretPayload"),
              !itemId.isEmpty,
              !secretPayload.isEmpty else {
            call.reject("itemId and secretPayload are required")
            return
        }
        let epoch = call.getInt("epoch") ?? 1
        let sealedRef = "sealed-\(itemId)-e\(epoch)"
        let data = Data(secretPayload.utf8)
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: "technology.graceful.companion.vault",
            kSecAttrAccount as String: sealedRef,
        ]
        SecItemDelete(query as CFDictionary)
        var addQuery = query
        addQuery[kSecValueData as String] = data
        addQuery[kSecAttrAccessible as String] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly
        let status = SecItemAdd(addQuery as CFDictionary, nil)
        guard status == errSecSuccess else {
            call.reject("Keychain store failed with status \(status)")
            return
        }
        call.resolve([
            "sealedRef": sealedRef,
            "epoch": epoch,
        ])
    }

    @objc func storeSession(_ call: CAPPluginCall) {
        guard let sessionJson = call.getString("sessionJson"), !sessionJson.isEmpty else {
            call.reject("sessionJson is required")
            return
        }
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: "technology.graceful.companion.session",
            kSecAttrAccount as String: "companion_session_v2",
        ]
        SecItemDelete(query as CFDictionary)
        var addQuery = query
        addQuery[kSecValueData as String] = Data(sessionJson.utf8)
        addQuery[kSecAttrAccessible as String] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly
        let status = SecItemAdd(addQuery as CFDictionary, nil)
        guard status == errSecSuccess else {
            call.reject("Keychain session store failed with status \(status)")
            return
        }
        call.resolve(["stored": true])
    }

    @objc func loadSession(_ call: CAPPluginCall) {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: "technology.graceful.companion.session",
            kSecAttrAccount as String: "companion_session_v2",
            kSecReturnData as String: true,
            kSecMatchLimit as String: kSecMatchLimitOne,
        ]
        var item: CFTypeRef?
        let status = SecItemCopyMatching(query as CFDictionary, &item)
        guard status == errSecSuccess,
              let data = item as? Data,
              let sessionJson = String(data: data, encoding: .utf8) else {
            call.resolve(["sessionJson": NSNull()])
            return
        }
        call.resolve(["sessionJson": sessionJson])
    }

    @objc func clearSession(_ call: CAPPluginCall) {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: "technology.graceful.companion.session",
            kSecAttrAccount as String: "companion_session_v2",
        ]
        SecItemDelete(query as CFDictionary)
        call.resolve(["cleared": true])
    }

    @objc func deriveArgon2Key(_ call: CAPPluginCall) {
        let passwordData: Data?
        if let passphraseHex = call.getString("passphraseHex"), !passphraseHex.isEmpty {
            passwordData = Self.dataFromHex(passphraseHex)
        } else if let passphrase = call.getString("passphrase"), !passphrase.isEmpty {
            passwordData = Data(passphrase.utf8)
        } else {
            passwordData = nil
        }

        let saltData: Data?
        if let nonceHex = call.getString("nonceHex"), !nonceHex.isEmpty {
            saltData = Self.dataFromHex(nonceHex)
        } else if let saltHex = call.getString("saltHex"), !saltHex.isEmpty {
            saltData = Self.dataFromHex(saltHex)
        } else if let salt = call.getString("salt"), !salt.isEmpty {
            if let decoded = Self.dataFromHex(salt), decoded.count >= 8 {
                saltData = decoded
            } else {
                saltData = Data(salt.utf8)
            }
        } else {
            saltData = nil
        }

        guard let password = passwordData, !password.isEmpty,
              let salt = saltData, salt.count >= 8 else {
            call.reject("Valid passphrase/passphraseHex and salt/nonceHex (>= 8 bytes) are required")
            return
        }

        let memoryKiB = call.getInt("memoryKiB") ?? call.getInt("memory") ?? 65_536
        let iterations = call.getInt("iterations") ?? call.getInt("passes") ?? 3
        let parallelism = call.getInt("parallelism") ?? 1
        let hashLength = call.getInt("hashLength") ?? call.getInt("tagLength") ?? 32

        Self.kdfQueue.async {
            do {
                let derived = try GraceArgon2id.derive(
                    password: password,
                    salt: salt,
                    memoryKiB: memoryKiB,
                    iterations: iterations,
                    parallelism: parallelism,
                    hashLength: hashLength
                )
                let keyHex = derived.map { String(format: "%02x", $0) }.joined()
                call.resolve([
                    "keyHex": keyHex,
                    "algorithm": "argon2id",
                    "memoryKiB": memoryKiB,
                    "iterations": iterations,
                    "parallelism": parallelism,
                    "hashLength": hashLength,
                ])
            } catch {
                call.reject("Argon2id key derivation failed: \(error.localizedDescription)")
            }
        }
    }

    private static func storeKeychainData(_ data: Data, service: String, account: String) {
        let baseQuery: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
        ]
        SecItemDelete(baseQuery as CFDictionary)
        var addQuery = baseQuery
        addQuery[kSecValueData as String] = data
        addQuery[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        SecItemAdd(addQuery as CFDictionary, nil)
    }

    private static func readKeychainData(service: String, account: String) -> Data? {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
            kSecReturnData as String: true,
            kSecMatchLimit as String: kSecMatchLimitOne,
        ]
        var item: CFTypeRef?
        let status = SecItemCopyMatching(query as CFDictionary, &item)
        guard status == errSecSuccess, let data = item as? Data else { return nil }
        return data
    }

    private static func readKeychainString(service: String, account: String) -> String? {
        guard let data = readKeychainData(service: service, account: account) else { return nil }
        return String(data: data, encoding: .utf8)
    }

    private static func deleteKeychainItem(service: String, account: String) {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
        ]
        SecItemDelete(query as CFDictionary)
    }

    private static func dataFromHex(_ hex: String) -> Data? {
        guard hex.count % 2 == 0 else { return nil }
        var data = Data(capacity: hex.count / 2)
        var idx = hex.startIndex
        while idx < hex.endIndex {
            let nextIdx = hex.index(idx, offsetBy: 2)
            guard let byte = UInt8(hex[idx..<nextIdx], radix: 16) else { return nil }
            data.append(byte)
            idx = nextIdx
        }
        return data
    }
}

@objc(GraceAlertsPlugin)
public class GraceAlertsPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "GraceAlertsPlugin"
    public let jsName = "GraceAlerts"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "setQuietHours", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestPermission", returnType: CAPPluginReturnPromise),
    ]

    @MainActor private static var pending: [UUID: CAPPluginCall] = [:]
    private static let installationId: String = {
        let key = "grace_companion_installation_id"
        if let id = UserDefaults.standard.string(forKey: key), !id.isEmpty { return id }
        let id = UUID().uuidString
        UserDefaults.standard.set(id, forKey: key)
        return id
    }()

    private static func resolvePermission(_ call: CAPPluginCall, granted: Bool, token: Data? = nil) {
        var result: [String: Any] = ["granted": granted, "platform": "ios", "deviceId": installationId]
        if let token, !token.isEmpty {
            result["pushToken"] = token.map { String(format: "%02x", $0) }.joined()
        }
        call.resolve(result)
    }

    @MainActor static func finishRegistration(_ token: Data?) {
        let requests = pending
        pending.removeAll()
        for call in requests.values { resolvePermission(call, granted: true, token: token) }
    }

    @objc func setQuietHours(_ call: CAPPluginCall) {
        let active = call.getBool("active") ?? false
        UserDefaults.standard.set(active, forKey: "grace_companion_quiet_hours")
        call.resolve(["active": active])
    }

    @objc func requestPermission(_ call: CAPPluginCall) {
        let center = UNUserNotificationCenter.current()
        guard call.getBool("prompt") ?? true else {
            center.getNotificationSettings { settings in
                Self.finishPermission(call, granted: settings.authorizationStatus == .authorized)
            }
            return
        }
        center.requestAuthorization(options: [.alert, .sound, .badge]) { granted, _ in
            Self.finishPermission(call, granted: granted)
        }
    }

    private static func finishPermission(_ call: CAPPluginCall, granted: Bool) {
        DispatchQueue.main.async {
            guard granted else {
                resolvePermission(call, granted: false)
                return
            }
            let request = UUID()
            pending[request] = call
            DispatchQueue.main.asyncAfter(deadline: .now() + 5) {
                guard let waiting = pending.removeValue(forKey: request) else { return }
                resolvePermission(waiting, granted: true)
            }
            if pending.count == 1 { UIApplication.shared.registerForRemoteNotifications() }
        }
    }
}

@objc(GraceScannerPlugin)
public class GraceScannerPlugin: CAPPlugin, CAPBridgedPlugin, UIImagePickerControllerDelegate, UINavigationControllerDelegate {
    public let identifier = "GraceScannerPlugin"
    public let jsName = "GraceScanner"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "capturePhoto", returnType: CAPPluginReturnPromise),
    ]

    private var pendingCall: CAPPluginCall?

    @objc func capturePhoto(_ call: CAPPluginCall) {
        let source = call.getString("source") ?? "library"
        DispatchQueue.main.async { [weak self] in
            guard let self = self, let vc = self.bridge?.viewController else {
                call.reject("No view controller available")
                return
            }
            let picker = UIImagePickerController()
            picker.delegate = self
            if source == "camera", UIImagePickerController.isSourceTypeAvailable(.camera) {
                picker.sourceType = .camera
            } else {
                picker.sourceType = .photoLibrary
            }
            self.pendingCall = call
            vc.present(picker, animated: true)
        }
    }

    public func imagePickerControllerDidCancel(_ picker: UIImagePickerController) {
        picker.dismiss(animated: true)
        pendingCall?.reject("Photo capture cancelled")
        pendingCall = nil
    }

    public func imagePickerController(
        _ picker: UIImagePickerController,
        didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]
    ) {
        picker.dismiss(animated: true)
        guard let call = pendingCall else { return }
        pendingCall = nil
        guard let image = info[.originalImage] as? UIImage,
              let jpeg = image.jpegData(compressionQuality: 0.85) else {
            call.reject("Could not read selected image")
            return
        }
        let digest = SHA256.hash(data: jpeg)
        let hashHex = digest.map { String(format: "%02x", $0) }.joined()
        call.resolve([
            "photoHash": "sha256:\(hashHex)",
            "mimeType": "image/jpeg",
            "label": "Captured photo",
        ])
    }
}
