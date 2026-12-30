import SwiftUI
import WatchConnectivity
import Combine

@main
struct AfterhoursWatchApp: App {
    @StateObject private var remote = WatchRemote()
    var body: some Scene {
        WindowGroup { RemoteView(remote: remote) }
    }
}

final class WatchRemote: NSObject, ObservableObject, WCSessionDelegate {
    @Published private(set) var state: WatchState?
    @Published private(set) var status = "Connecting to iPhone…"
    @Published private(set) var busy = false
    @Published private(set) var connected = false
    private var active: UUID?

    override init() {
        super.init()
        if WCSession.isSupported() {
            WCSession.default.delegate = self
            WCSession.default.activate()
        } else { status = "WatchConnectivity unavailable" }
    }

    func session(_ session: WCSession, activationDidCompleteWith activationState: WCSessionActivationState, error: Error?) {
        DispatchQueue.main.async { self.refresh() }
    }
    func sessionReachabilityDidChange(_ session: WCSession) {
        DispatchQueue.main.async {
            if !session.isReachable { self.disconnect("iPhone not reachable") }
            else { self.refresh() }
        }
    }

    func refresh() {
        guard !busy else { return }
        request(["op":"snapshot"])
    }

    func command(_ action: String, index: Int? = nil, favorite: Bool? = nil, at: Double? = nil) {
        guard let s = state, connected, !busy, !s.locked else { return }
        let command = WatchCommand(epoch: s.epoch, session: s.session,
                                   queueRevision: s.queueRevision, action: action,
                                   favorite: favorite, at: at, index: index)
        guard let data = try? JSONEncoder().encode(command) else { return }
        request(["op":"command", "command":data])
    }

    private func disconnect(_ message: String) {
        active = nil; busy = false; connected = false; state = nil; status = message
    }

    private func request(_ message: [String: Any]) {
        guard WCSession.isSupported(), WCSession.default.activationState == .activated,
              WCSession.default.isCompanionAppInstalled, WCSession.default.isReachable else {
            disconnect("Open Afterhours on your paired iPhone."); return
        }
        let token = UUID()
        active = token; busy = true
        WCSession.default.sendMessage(message, replyHandler: { reply in
            DispatchQueue.main.async {
                guard self.active == token else { return }
                guard let data = reply[WatchWire.replyKey] as? Data, data.count <= WatchWire.maxReply,
                      let response = try? JSONDecoder().decode(WatchReply.self, from: data) else {
                    self.disconnect("Invalid response from iPhone"); return
                }
                self.active = nil; self.busy = false
                self.connected = response.state != nil
                self.state = response.state
                self.status = response.state?.locked == true ? "Unlock on iPhone" : response.message
            }
        }, errorHandler: { _ in
            DispatchQueue.main.async {
                guard self.active == token else { return }
                self.disconnect("No response. Open the iPhone app and refresh.")
            }
        })
        DispatchQueue.main.asyncAfter(deadline: .now() + 6) {
            guard self.active == token else { return }
            self.disconnect("Timed out. Refresh before trying again.")
        }
    }
}

struct RemoteView: View {
    @ObservedObject var remote: WatchRemote
    @Environment(\.scenePhase) private var scenePhase
    private let clock = Timer.publish(every: 3, on: .main, in: .common).autoconnect()
    @State private var page = 0

    var body: some View {
        TabView(selection: $page) {
            now.tag(0)
            queue.tag(1)
        }
        .tabViewStyle(.page)
        .onAppear { remote.refresh() }
        .onChange(of: scenePhase) { _, phase in
            if phase == .active { remote.refresh() }
        }
        .onReceive(clock) { _ in
            if scenePhase == .active { remote.refresh() }
        }
    }

    private var canControl: Bool {
        remote.connected && !remote.busy && remote.state?.locked == false
    }
    private var playing: Bool {
        ["playing", "buffering", "loading", "seeking"].contains(remote.state?.phase ?? "")
    }

    private var now: some View {
        ScrollView {
            VStack(spacing: 6) {
                if let s = remote.state, let t = s.track, !s.locked {
                    Cover(track: t)
                    Text(t.title).font(.headline).lineLimit(2).multilineTextAlignment(.center)
                    Text(t.artist).font(.caption2).foregroundStyle(.secondary).lineLimit(1)
                    if s.duration > 0 {
                        ProgressView(value: min(max(0, s.at / s.duration), 1))
                            .accessibilityLabel("Playback position")
                        HStack {
                            Text(time(s.at))
                            Spacer()
                            Text(time(s.duration))
                        }.font(.caption2).monospacedDigit()
                    }
                    HStack(spacing: 4) {
                        Button { remote.command("previous") } label: { Image(systemName: "backward.fill") }
                            .accessibilityLabel("Previous")
                        Button { remote.command(playing ? "pause" : "play") } label: {
                            Image(systemName: playing ? "pause.fill" : "play.fill").font(.title3)
                        }.tint(.mint).accessibilityLabel(playing ? "Pause" : "Resume")
                        Button { remote.command("next") } label: { Image(systemName: "forward.fill") }
                            .accessibilityLabel("Next")
                    }.buttonStyle(.bordered).disabled(!canControl)
                    HStack {
                        Button { remote.command("seek", at: max(0, s.at - 15)) } label: {
                            Image(systemName: "gobackward.15")
                        }.accessibilityLabel("Back 15 seconds").disabled(!canControl || s.duration <= 0)
                        Button { remote.command("favorite", favorite: !(t.favorite ?? false)) } label: {
                            Image(systemName: t.favorite == true ? "heart.fill" : "heart")
                        }.tint(.pink).accessibilityLabel(t.favorite == true ? "Remove favourite" : "Favourite")
                            .disabled(!canControl)
                        Button { remote.command("seek", at: min(s.duration, s.at + 15)) } label: {
                            Image(systemName: "goforward.15")
                        }.accessibilityLabel("Forward 15 seconds").disabled(!canControl || s.duration <= 0)
                    }.buttonStyle(.borderless)
                } else {
                    Image(systemName: "waveform.circle").font(.largeTitle).foregroundStyle(.mint)
                    Text("Afterhours").font(.headline)
                    Text("Open the phone app, start a track and enable Apple Watch remote.").font(.caption2)
                        .multilineTextAlignment(.center)
                }
                Text(remote.status).font(.caption2).foregroundStyle(.secondary)
                if !remote.connected {
                    Button("Refresh") { remote.refresh() }.disabled(remote.busy)
                }
            }.padding(.horizontal, 3)
        }
    }

    private var queue: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 8) {
                Text("Up next").font(.headline)
                if let s = remote.state, !s.locked {
                    Text("\(s.queueCount) queued").font(.caption2).foregroundStyle(.secondary)
                    if s.queue.isEmpty { Text("Queue is empty. Add music on your phone.").font(.caption) }
                    ForEach(s.queue, id: \.index) { t in
                        VStack(alignment: .leading, spacing: 3) {
                            Text(t.title).font(.caption).lineLimit(2)
                            Text(t.artist).font(.caption2).foregroundStyle(.secondary).lineLimit(1)
                            if t.available != true { Text("Unavailable").font(.caption2).foregroundStyle(.orange) }
                            HStack {
                                Button { remote.command("queueMoveUp", index: t.index) } label: {
                                    Image(systemName: "arrow.up")
                                }.accessibilityLabel("Move \(t.title) up")
                                    .disabled(!canControl || t.index == 0)
                                Button(role: .destructive) { remote.command("queueRemove", index: t.index) } label: {
                                    Image(systemName: "xmark")
                                }.accessibilityLabel("Remove \(t.title)").disabled(!canControl)
                            }.buttonStyle(.bordered)
                        }
                        Divider()
                    }
                    if s.queueCount > s.queue.count { Text("First \(s.queue.count) shown. Use your iPhone for the full queue.").font(.caption2) }
                } else { Text("Connect to iPhone to view your queue.").font(.caption2) }
                Text(remote.status).font(.caption2).foregroundStyle(.secondary)
            }.frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, 3)
        }
    }

    private func time(_ value: Double) -> String {
        let s = Int(max(0, min(value, 10000000)))
        return String(format: "%d:%02d", s / 60, s % 60)
    }
}

struct Cover: View {
    let track: WatchTrack
    private let colors: [[Color]] = [
        [Color(red:0.89,green:0.66,blue:0.37), .brown],
        [.gray, .indigo], [.orange,.purple], [.green,.teal], [.purple,.indigo]
    ]
    var body: some View {
        ZStack {
            RoundedRectangle(cornerRadius: 10)
                .fill(LinearGradient(colors: colors[max(0,min(track.art,4))], startPoint: .topLeading, endPoint: .bottomTrailing))
            Text(String(track.title.prefix(1))).font(.system(size: 32, weight: .semibold, design: .rounded))
        }
        .frame(width: 60, height: 60)
        .accessibilityLabel("Generated cover for \(track.title)")
    }
}
