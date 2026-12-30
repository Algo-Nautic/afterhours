import Foundation

// Bounded, metadata-only transport. No vault keys, credentials, raw media URLs,
// listening history or audio files ever cross this protocol.
struct WatchTrack: Codable {
    let title: String
    let artist: String
    let art: Int
    let favorite: Bool?
    let index: Int?
    let available: Bool?
}

struct WatchState: Codable {
    let epoch: String
    let session: Int
    let locked: Bool
    let phase: String
    let at: Double
    let duration: Double
    let track: WatchTrack?
    let queueRevision: Int
    let queueCount: Int
    let queue: [WatchTrack]
}

struct WatchCommand: Codable {
    let epoch: String
    let session: Int
    let queueRevision: Int
    let action: String
    var favorite: Bool? = nil
    var at: Double? = nil
    var index: Int? = nil
}

struct WatchReply: Codable {
    let ok: Bool
    let message: String
    let state: WatchState?
}

enum WatchWire {
    static let replyKey = "reply"
    static let maxReply = 40_000
    static let maxCommand = 4_096

    static func error(_ text: String) -> [String: Any] {
        let payload = WatchReply(ok: false, message: text, state: nil)
        return [replyKey: (try? JSONEncoder().encode(payload)) ?? Data()]
    }
}
