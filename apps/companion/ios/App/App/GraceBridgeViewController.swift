// spec/companion/index.md, "Story: Be in a call with Margaret from my phone"; spec/shared/calling.md, "Story: Answer a call"
import Capacitor
import UIKit
import WebKit

public class GraceBridgeViewController: CAPBridgeViewController, WKUIDelegate {
    private static let trustedHttpsHosts: Set<String> = [
        "companion.graceforseniors.com",
        "companion-staging.graceforseniors.com",
        "app.graceforseniors.com",
        "app-staging.graceforseniors.com",
    ]

    private weak var capacitorUIDelegate: WKUIDelegate?

    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(GraceVoipPlugin())
        bridge?.registerPluginInstance(GraceRtcPlugin())
        bridge?.registerPluginInstance(GraceVaultPlugin())
        bridge?.registerPluginInstance(GraceAlertsPlugin())
        bridge?.registerPluginInstance(GraceScannerPlugin())
        installTrustedMediaDelegate()
    }

    override open func viewDidLoad() {
        super.viewDidLoad()
        installTrustedMediaDelegate()
    }

    private func installTrustedMediaDelegate() {
        guard let wv = webView else { return }
        if let existing = wv.uiDelegate, existing !== self {
            capacitorUIDelegate = existing
        }
        wv.uiDelegate = self
    }

    private func isTrustedGraceOrigin(_ origin: WKSecurityOrigin) -> Bool {
        let scheme = origin.protocol.lowercased()
        let host = origin.host.lowercased()
        guard !scheme.isEmpty, !host.isEmpty else { return false }

        if let localUrl = bridge?.config.localURL,
           let localScheme = localUrl.scheme?.lowercased(),
           let localHost = localUrl.host?.lowercased(),
           scheme == localScheme,
           host == localHost,
           Self.effectivePort(scheme: scheme, port: origin.port) == Self.effectivePort(scheme: localScheme, port: localUrl.port ?? 0) {
            return true
        }

        if scheme == "https",
           Self.trustedHttpsHosts.contains(host),
           Self.effectivePort(scheme: scheme, port: origin.port) == 443 {
            return true
        }

        return false
    }

    private static func effectivePort(scheme: String, port: Int) -> Int {
        if port > 0 { return port }
        switch scheme {
        case "https": return 443
        case "http": return 80
        default: return 0
        }
    }

    @available(iOS 15.0, *)
    public func webView(
        _ webView: WKWebView,
        requestMediaCapturePermissionFor origin: WKSecurityOrigin,
        initiatedByFrame frame: WKFrameInfo,
        type: WKMediaCaptureType,
        decisionHandler: @escaping (WKPermissionDecision) -> Void
    ) {
        if frame.isMainFrame && isTrustedGraceOrigin(origin) {
            decisionHandler(.grant)
        } else {
            decisionHandler(.deny)
        }
    }

    public func webView(
        _ webView: WKWebView,
        runJavaScriptAlertPanelWithMessage message: String,
        initiatedByFrame frame: WKFrameInfo,
        completionHandler: @escaping () -> Void
    ) {
        if let delegate = capacitorUIDelegate,
           delegate.responds(to: #selector(WKUIDelegate.webView(_:runJavaScriptAlertPanelWithMessage:initiatedByFrame:completionHandler:))) {
            delegate.webView?(webView, runJavaScriptAlertPanelWithMessage: message, initiatedByFrame: frame, completionHandler: completionHandler)
            return
        }
        completionHandler()
    }

    public func webView(
        _ webView: WKWebView,
        runJavaScriptConfirmPanelWithMessage message: String,
        initiatedByFrame frame: WKFrameInfo,
        completionHandler: @escaping (Bool) -> Void
    ) {
        if let delegate = capacitorUIDelegate,
           delegate.responds(to: #selector(WKUIDelegate.webView(_:runJavaScriptConfirmPanelWithMessage:initiatedByFrame:completionHandler:))) {
            delegate.webView?(webView, runJavaScriptConfirmPanelWithMessage: message, initiatedByFrame: frame, completionHandler: completionHandler)
            return
        }
        completionHandler(false)
    }

    public func webView(
        _ webView: WKWebView,
        runJavaScriptTextInputPanelWithPrompt prompt: String,
        defaultText: String?,
        initiatedByFrame frame: WKFrameInfo,
        completionHandler: @escaping (String?) -> Void
    ) {
        if let delegate = capacitorUIDelegate,
           delegate.responds(to: #selector(WKUIDelegate.webView(_:runJavaScriptTextInputPanelWithPrompt:defaultText:initiatedByFrame:completionHandler:))) {
            delegate.webView?(webView, runJavaScriptTextInputPanelWithPrompt: prompt, defaultText: defaultText, initiatedByFrame: frame, completionHandler: completionHandler)
            return
        }
        completionHandler(nil)
    }

    public func webView(
        _ webView: WKWebView,
        createWebViewWith configuration: WKWebViewConfiguration,
        for navigationAction: WKNavigationAction,
        windowFeatures: WKWindowFeatures
    ) -> WKWebView? {
        return capacitorUIDelegate?.webView?(webView, createWebViewWith: configuration, for: navigationAction, windowFeatures: windowFeatures)
    }

    public func webViewDidClose(_ webView: WKWebView) {
        capacitorUIDelegate?.webViewDidClose?(webView)
    }
}
