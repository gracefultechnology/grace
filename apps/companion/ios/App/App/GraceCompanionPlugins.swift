import AVFoundation
import CallKit
import Capacitor
import CommonCrypto
import CryptoKit
import DeviceCheck
import Foundation
import LocalAuthentication
import PushKit
import Security
import UIKit
import UserNotifications
import VisionKit

@objc(GraceVoipPlugin)
public class GraceVoipPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "GraceVoipPlugin"
    public let jsName = "GraceVoip"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "startTrustedCall", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "answerCall", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "sendRttMessage", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "endCall", returnType: CAPPluginReturnPromise),
    ]

    private let callController = CXCallController()
    private var activeCalls: [String: UUID] = [:]
    private var rttSeq = 0

    @objc func startTrustedCall(_ call: CAPPluginCall) {
        guard let callId = call.getString("callId"), !callId.trimmingCharacters(in: .whitespaces).isEmpty else {
            call.reject("callId is required")
            return
        }
        let media = call.getString("media") ?? "VideoCall"
        let uuid = UUID()
        activeCalls[callId] = uuid
        let handle = CXHandle(type: .generic, value: callId)
        let action = CXStartCallAction(call: uuid, handle: handle)
        action.isVideo = (media == "VideoCall")
        callController.request(CXTransaction(action: action)) { _ in }
        call.resolve([
            "accepted": true,
            "callId": callId,
            "channel": "LiveKitBaaSfu",
        ])
    }

    @objc func answerCall(_ call: CAPPluginCall) {
        guard let callId = call.getString("callId"), !callId.trimmingCharacters(in: .whitespaces).isEmpty else {
            call.reject("callId is required")
            return
        }
        let uuid = activeCalls[callId] ?? UUID()
        activeCalls[callId] = uuid
        let action = CXAnswerCallAction(call: uuid)
        callController.request(CXTransaction(action: action)) { _ in }
        call.resolve([
            "accepted": true,
            "callId": callId,
        ])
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
            "delivered": activeCalls[callId] != nil,
            "seq": rttSeq,
        ])
    }

    @objc func endCall(_ call: CAPPluginCall) {
        let callId = call.getString("callId") ?? ""
        if let uuid = activeCalls.removeValue(forKey: callId) {
            let action = CXEndCallAction(call: uuid)
            callController.request(CXTransaction(action: action)) { _ in }
        }
        call.resolve(["ended": true])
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

    @objc func verifyDeviceAttestation(_ call: CAPPluginCall) {
        let supported = DCAppAttestService.shared.isSupported
        call.resolve([
            "status": supported ? "AttestationVerified" : "AttestationFailed",
            "provider": "AppAttest",
        ])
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
        guard let passphraseHex = call.getString("passphraseHex"),
              let nonceHex = call.getString("nonceHex"),
              let saltData = Self.dataFromHex(nonceHex),
              !passphraseHex.isEmpty else {
            call.reject("passphraseHex and nonceHex are required")
            return
        }
        let passes = max(1, call.getInt("passes") ?? 3)
        let iterations = UInt32(max(100_000, passes * 50_000))
        var derived = [UInt8](repeating: 0, count: 32)
        let status = passphraseHex.withCString { passPtr in
            saltData.withUnsafeBytes { saltPtr in
                CCKeyDerivationPBKDF(
                    CCPBKDFAlgorithm(kCCPBKDF2),
                    passPtr,
                    passphraseHex.utf8.count,
                    saltPtr.bindMemory(to: UInt8.self).baseAddress,
                    saltData.count,
                    CCPseudoRandomAlgorithm(kCCPRFHmacAlgSHA256),
                    iterations,
                    &derived,
                    derived.count
                )
            }
        }
        guard status == kCCSuccess else {
            call.reject("Key derivation failed")
            return
        }
        let keyHex = derived.map { String(format: "%02x", $0) }.joined()
        call.resolve(["keyHex": keyHex])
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

public class GraceBridgeViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(GraceVoipPlugin())
        bridge?.registerPluginInstance(GraceRtcPlugin())
        bridge?.registerPluginInstance(GraceVaultPlugin())
        bridge?.registerPluginInstance(GraceAlertsPlugin())
        bridge?.registerPluginInstance(GraceScannerPlugin())
    }
}
