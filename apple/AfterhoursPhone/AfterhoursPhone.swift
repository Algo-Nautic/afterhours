import SwiftUI
import WebKit
import WatchConnectivity
import AVFoundation
import UIKit

@main
struct AfterhoursPhoneApp: App {
    @StateObject private var bridge = PhoneBridge()

    var body: some Scene {
        WindowGroup {
            VStack(spacing: 6) {
                Toggle("Apple Watch remote", isOn: $bridge.enabled)
                    .padding(.horizontal)
                    .accessibilityHint("Shares current track and queue with your paired watch while this app is reachable.")
                HStack {
                    Text(bridge.enabled ? bridge.connection : "Remote off")
                        .font(.caption).foregroundStyle(.secondary)
                    Spacer()
                    Button("Reload") { bridge.reload() }.font(.caption)
                }.padding(.horizontal)
                if let webView = bridge.webView {
                    PlayerWebView(webView: webView)
                } else {
                    Text("Afterhours URL configuration is invalid.")
                }
            }
            .onDisappear { bridge.enabled = false }
        }
    }
}

struct PlayerWebView: UIViewRepresentable {
    let webView: WKWebView
    func makeUIView(context: Context) -> WKWebView { webView }
    func updateUIView(_ uiView: WKWebView, context: Context) {}
}

final class PhoneBridge: NSObject, ObservableObject, WKNavigationDelegate, WCSessionDelegate {
    @Published var enabled = false // Every launch starts off. Never silently pair/control.
    @Published private(set) var connection = "Waiting for paired watch"
    private let site: URL?
    private(set) var webView: WKWebView?

    override init() {
        self.site = URL(string: Bundle.main.object(forInfoDictionaryKey: "AfterhoursURL") as? String ?? "")
        super.init()
        if let site, Self.validSite(site) {
            let configuration = WKWebViewConfiguration()
            // No remote script-message handler; only this wrapper evaluates fixed
            // methods on the trusted main frame. Existing app remains the player.
            configuration.userContentController.addUserScript(WKUserScript(
                source: "Object.defineProperty(window, '__afterhoursWatchHost', {value:true});",
                injectionTime: .atDocumentStart, forMainFrameOnly: true
            ))
            configuration.allowsInlineMediaPlayback = true
            // Honor normal iOS media user-activation rules; start on the phone first.
            webView = WKWebView(frame: .zero, configuration: configuration)
            webView?.navigationDelegate = self
            webView?.load(URLRequest(url: site))
            try? AVAudioSession.sharedInstance().setCategory(.playback)
        }
        if WCSession.isSupported() {
            WCSession.default.delegate = self
            WCSession.default.activate()
        }
    }

    static func validSite(_ url: URL) -> Bool {
        // Both named repositories belong to this existing Afterhours project.
        url.scheme == "https" && ["algo-nautic.github.io", "jaiparmani.github.io"].contains(url.host?.lowercased() ?? "")
            && url.port == nil && url.user == nil && url.password == nil
            && (url.path == "/afterhours" || url.path == "/afterhours/")
    }

    private func trusted(_ url: URL?) -> Bool {
        guard let url, let site, Self.validSite(site) else { return false }
        return url.scheme == site.scheme && url.host?.lowercased() == site.host?.lowercased()
            && url.port == nil && url.user == nil && url.password == nil
            && (url.path == "/afterhours" || url.path.hasPrefix("/afterhours/"))
    }

    func reload() {
        enabled = false
        if let site, Self.validSite(site) { webView?.load(URLRequest(url: site)) }
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard trusted(action.request.url) else {
            // Untrusted links cannot replace the app, run the bridge or read its
            // local storage. User may open an explicitly tapped HTTPS link in Safari.
            if action.navigationType == .linkActivated,
               action.targetFrame?.isMainFrame != false,
               let url = action.request.url, url.scheme == "https" {
                UIApplication.shared.open(url)
            }
            decisionHandler(.cancel); return
        }
        decisionHandler(.allow)
    }

    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse,
                 decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        decisionHandler(trusted(response.response.url) ? .allow : .cancel)
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        enabled = false
        connection = "Player closed. Reload on iPhone."
    }

    private func updateConnection(_ session: WCSession) {
        DispatchQueue.main.async {
            self.connection = session.activationState != .activated ? "Connecting…" :
                !session.isPaired ? "Pair an Apple Watch" :
                !session.isWatchAppInstalled ? "Install Afterhours on Watch" :
                session.isReachable ? "Watch reachable" : "Watch not reachable"
        }
    }

    func session(_ session: WCSession, activationDidCompleteWith activationState: WCSessionActivationState, error: Error?) {
        updateConnection(session)
    }
    func sessionReachabilityDidChange(_ session: WCSession) { updateConnection(session) }
    func sessionWatchStateDidChange(_ session: WCSession) { updateConnection(session) }
    func sessionDidBecomeInactive(_ session: WCSession) {
        DispatchQueue.main.async { self.enabled = false }
        updateConnection(session)
    }
    func sessionDidDeactivate(_ session: WCSession) {
        DispatchQueue.main.async { self.enabled = false }
        session.activate()
    }

    // Interactive only: no background transfers, durable queue or replay of
    // stale commands after reconnection. All received values are structured.
    func session(_ session: WCSession, didReceiveMessage message: [String: Any],
                 replyHandler: @escaping ([String: Any]) -> Void) {
        DispatchQueue.main.async {
            guard self.enabled, session.isPaired, session.isWatchAppInstalled,
                  let webView = self.webView, self.trusted(webView.url), !webView.isLoading else {
                replyHandler(WatchWire.error("Open Afterhours on iPhone and enable the Watch remote.")); return
            }
            let source: String
            var arguments: [String: Any] = [:]
            switch message["op"] as? String {
            case "snapshot":
                source = """
                    if (!window.AfterhoursWatch) return {ok:false,message:'Watch bridge is not deployed at this app URL.',state:null};
                    return {ok:true,message:'Connected',state:window.AfterhoursWatch.snapshot()};
                    """
            case "command":
                guard let data = message["command"] as? Data, data.count <= WatchWire.maxCommand,
                      let command = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else {
                    replyHandler(WatchWire.error("Invalid command.")); return
                }
                arguments["command"] = command
                source = """
                    if (!window.AfterhoursWatch) return {ok:false,message:'Watch bridge unavailable.',state:null};
                    return window.AfterhoursWatch.command(command);
                    """
            default:
                replyHandler(WatchWire.error("Unsupported request.")); return
            }
            webView.callAsyncJavaScript(source, arguments: arguments, in: nil, in: .page) { result in
                guard self.enabled, self.trusted(webView.url) else {
                    replyHandler(WatchWire.error("Remote disabled.")); return
                }
                guard case .success(let object) = result,
                      JSONSerialization.isValidJSONObject(object),
                      let data = try? JSONSerialization.data(withJSONObject: object),
                      data.count <= WatchWire.maxReply,
                      (try? JSONDecoder().decode(WatchReply.self, from: data)) != nil else {
                    replyHandler(WatchWire.error("Player unavailable. Open the iPhone app.")); return
                }
                replyHandler([WatchWire.replyKey: data])
            }
        }
    }
}
