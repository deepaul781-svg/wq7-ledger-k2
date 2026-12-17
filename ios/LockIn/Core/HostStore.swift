import Foundation

/// Events this phone is hosting (the host token is the key to manage them).
struct HostedEvent: Codable, Hashable, Identifiable {
    var slug: String
    var hostToken: String
    var title: String
    var startsAt: Date
    var theme: String
    var id: String { slug }
}

@MainActor
final class HostStore: ObservableObject {
    @Published private(set) var events: [HostedEvent] = []
    @Published var myName: String {
        didSet { UserDefaults.standard.set(myName, forKey: "lk_name") }
    }
    private let key = "lk_hosting"

    init() {
        myName = UserDefaults.standard.string(forKey: "lk_name") ?? ""
        if let data = UserDefaults.standard.data(forKey: key),
           let list = try? JSONDecoder().decode([HostedEvent].self, from: data) {
            events = list
        }
    }

    var upcoming: [HostedEvent] {
        events.filter { $0.startsAt > Date().addingTimeInterval(-2 * 86_400) }.sorted { $0.startsAt < $1.startsAt }
    }
    var past: [HostedEvent] {
        events.filter { $0.startsAt <= Date().addingTimeInterval(-2 * 86_400) }.sorted { $0.startsAt > $1.startsAt }
    }

    func save(_ e: HostedEvent) {
        events.removeAll { $0.slug == e.slug }
        events.insert(e, at: 0)
        persist()
    }

    func remove(_ slug: String) {
        events.removeAll { $0.slug == slug }
        persist()
    }

    private func persist() {
        UserDefaults.standard.set(try? JSONEncoder().encode(events), forKey: key)
    }
}
