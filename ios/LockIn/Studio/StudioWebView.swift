import SwiftUI
import UIKit
import WebKit

/// One screen of the bundled studio site (royal Home, guest book, designs, drafts) in a WKWebView.
/// Pages talk to the app through `window.webkit.messageHandlers.lockin` for haptics and the share sheet.
struct StudioWebView: UIViewRepresentable {
    let start: String
    var reloadToken: Int = 0

    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(StudioSchemeHandler.shared, forURLScheme: StudioSchemeHandler.scheme)
        config.websiteDataStore = .default()   // shared by every tab, so drafts made in the book show in Drafts
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = .all
        let content = WKUserContentController()
        content.add(WeakHandler(context.coordinator), name: "lockin")
        content.addUserScript(WKUserScript(source: Self.inAppScript, injectionTime: .atDocumentStart, forMainFrameOnly: false))
        config.userContentController = content

        let web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = context.coordinator
        web.uiDelegate = context.coordinator
        web.isOpaque = false
        web.backgroundColor = UIColor(Brand.ivory)
        web.scrollView.backgroundColor = UIColor(Brand.ivory)
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.allowsBackForwardNavigationGestures = true
        web.accessibilityIdentifier = "studio-\(start)"
        #if DEBUG
        if #available(iOS 16.4, *) { web.isInspectable = true }
        #endif
        context.coordinator.lastReload = reloadToken
        web.load(URLRequest(url: StudioSchemeHandler.url(start)))
        return web
    }

    func updateUIView(_ web: WKWebView, context: Context) {
        // Tapping the current tab again takes it back to its first page.
        if context.coordinator.lastReload != reloadToken {
            context.coordinator.lastReload = reloadToken
            web.load(URLRequest(url: StudioSchemeHandler.url(start)))
        }
    }

    /// The website's own header, footer and back-to-home links are replaced by the app's tab bar.
    static let inAppScript = """
    (function () {
      var d = document.documentElement; d.classList.add('in-app');
      var s = document.createElement('style');
      s.textContent = 'html.in-app header.nav, html.in-app body > footer, html.in-app .hud.top { display: none !important; }';
      d.appendChild(s);
      window.LockInApp = {
        haptic: function (kind) { try { webkit.messageHandlers.lockin.postMessage({ type: 'haptic', kind: String(kind || 'light') }); } catch (e) {} },
        share: function (text, url) { try { webkit.messageHandlers.lockin.postMessage({ type: 'share', text: String(text || ''), url: String(url || '') }); } catch (e) {} }
      };
    })();
    """

    final class Coordinator: NSObject, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
        var lastReload = 0

        func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                     decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            guard let url = action.request.url, let scheme = url.scheme?.lowercased() else { return decisionHandler(.cancel) }
            if scheme == StudioSchemeHandler.scheme || scheme == "about" || scheme == "data" || scheme == "blob" {
                return decisionHandler(.allow)
            }
            // Anything outside the app (web links, mail, phone, maps) opens in its own app, never inside LockIn.
            if ["http", "https", "mailto", "tel", "sms"].contains(scheme), action.navigationType == .linkActivated {
                UIApplication.shared.open(url)
            }
            decisionHandler(.cancel)
        }

        /// target="_blank" links load in place.
        func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                     for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
            if let url = action.request.url, url.scheme == StudioSchemeHandler.scheme { webView.load(URLRequest(url: url)) }
            return nil
        }

        func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { webView.reload() }

        func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
            guard let body = message.body as? [String: Any], let type = body["type"] as? String else { return }
            switch type {
            case "haptic": Haptics.play(body["kind"] as? String ?? "light")
            case "share":
                var items: [Any] = []
                if let text = body["text"] as? String, !text.isEmpty { items.append(text) }
                if let s = body["url"] as? String, let url = URL(string: s), !s.isEmpty { items.append(url) }
                if !items.isEmpty { Share.present(items, from: message.webView) }
            default: break
            }
        }
    }

    /// Avoids a retain cycle between the content controller and the coordinator.
    final class WeakHandler: NSObject, WKScriptMessageHandler {
        weak var target: WKScriptMessageHandler?
        init(_ target: WKScriptMessageHandler) { self.target = target }
        func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) { target?.userContentController(c, didReceive: m) }
    }
}

enum Haptics {
    static func play(_ kind: String) {
        switch kind {
        case "seal": UIImpactFeedbackGenerator(style: .heavy).impactOccurred()
        case "turn": UIImpactFeedbackGenerator(style: .soft).impactOccurred(intensity: 0.7)
        case "open": UIImpactFeedbackGenerator(style: .medium).impactOccurred()
        case "success": UINotificationFeedbackGenerator().notificationOccurred(.success)
        default: UIImpactFeedbackGenerator(style: .light).impactOccurred()
        }
    }
}

enum Share {
    static func present(_ items: [Any], from view: UIView?) {
        guard let root = view?.window?.rootViewController else { return }
        var top = root; while let next = top.presentedViewController { top = next }
        let sheet = UIActivityViewController(activityItems: items, applicationActivities: nil)
        if let pop = sheet.popoverPresentationController, let v = view {   // iPad: anchor the sheet
            pop.sourceView = v; pop.sourceRect = CGRect(x: v.bounds.midX, y: v.bounds.midY, width: 1, height: 1); pop.permittedArrowDirections = []
        }
        top.present(sheet, animated: true)
    }
}
