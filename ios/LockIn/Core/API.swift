import Foundation

struct APIError: LocalizedError {
    let message: String
    var errorDescription: String? { message }
}

/// Talks to the same Supabase functions as the website (see supabase/schema.sql).
/// With no database configured it uses an on-phone demo store with the same rules.
final class API {
    static let shared = API()

    private let decoder: JSONDecoder = {
        let d = JSONDecoder(); d.keyDecodingStrategy = .convertFromSnakeCase; return d
    }()
    private lazy var demo = DemoBackend()

    var guestToken: String {
        if let t = UserDefaults.standard.string(forKey: "lk_guest") { return t }
        let t = randomHex(16)
        UserDefaults.standard.set(t, forKey: "lk_guest")
        return t
    }

    // MARK: public calls

    func createEvent(_ e: NewEvent) async throws -> Created {
        let p: [String: Any] = [
            "title": e.title, "host_name": e.hostName, "starts_at": DateParse.string(e.startsAt),
            "location": e.location, "details": e.details, "theme": e.theme, "items": e.items,
            "chip_in": e.chipIn, "sweep_enabled": e.sweepEnabled, "rsvp_style": e.classic ? "classic" : "aussie",
            "guest_token": guestToken
        ]
        if Config.isDemo { return try demo.create(p) }
        return try decoder.decode(Created.self, from: try await rpc("create_event", ["p": p]))
    }

    func getEvent(_ slug: String, hostToken: String?) async throws -> EventView {
        if Config.isDemo { return try demo.view(slug, guest: guestToken, host: hostToken) }
        return try await event("get_event", ["p_slug": slug, "p_guest_token": guestToken, "p_host_token": hostToken.map { $0 as Any } ?? NSNull()])
    }

    func rsvp(_ slug: String, name: String, status: String, plusOnes: Int) async throws {
        if Config.isDemo { try demo.rsvp(slug, guest: guestToken, name: name, status: status, plusOnes: plusOnes); return }
        _ = try await rpc("rsvp", ["p_slug": slug, "p_guest_token": guestToken, "p_name": name, "p_status": status, "p_plus_ones": plusOnes])
    }

    func claim(_ slug: String, item: String, name: String) async throws {
        if Config.isDemo { try demo.claim(slug, guest: guestToken, item: item, name: name); return }
        _ = try await rpc("claim_item", ["p_slug": slug, "p_guest_token": guestToken, "p_item": item, "p_name": name])
    }

    func comment(_ slug: String, name: String, body: String) async throws {
        if Config.isDemo { try demo.comment(slug, name: name, body: body); return }
        _ = try await rpc("add_comment", ["p_slug": slug, "p_name": name, "p_body": body])
    }

    func update(_ slug: String, hostToken: String, _ fields: [String: Any]) async throws {
        if Config.isDemo { try demo.update(slug, host: hostToken, fields); return }
        _ = try await rpc("update_event", ["p_slug": slug, "p_host_token": hostToken, "p": fields])
    }

    func drawSweep(_ slug: String, hostToken: String, runners: Int) async throws {
        if Config.isDemo { try demo.sweep(slug, host: hostToken, runners: runners); return }
        _ = try await rpc("draw_sweep", ["p_slug": slug, "p_host_token": hostToken, "p_runners": runners])
    }

    func delete(_ slug: String, hostToken: String) async throws {
        if Config.isDemo { try demo.delete(slug, host: hostToken); return }
        _ = try await rpc("delete_event", ["p_slug": slug, "p_host_token": hostToken])
    }

    /// Fills a demo event with sample guests, claims, comments and a sweep (screenshots only).
    func seedShowcase(_ slug: String, hostToken: String, sweep: Bool) {
        guard Config.isDemo else { return }
        demo.seedShowcase(slug, host: hostToken, sweep: sweep)
    }

    // MARK: networking

    private func event(_ fn: String, _ args: [String: Any]) async throws -> EventView {
        try decoder.decode(EventView.self, from: try await rpc(fn, args))
    }

    private func rpc(_ fn: String, _ args: [String: Any]) async throws -> Data {
        guard let url = URL(string: "\(Config.supabaseURL)/rest/v1/rpc/\(fn)") else { throw APIError(message: "Bad server address") }
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue(Config.supabaseAnonKey, forHTTPHeaderField: "apikey")
        req.setValue("Bearer \(Config.supabaseAnonKey)", forHTTPHeaderField: "Authorization")
        req.httpBody = try JSONSerialization.data(withJSONObject: args)
        req.timeoutInterval = 20
        let data: Data, response: URLResponse
        do { (data, response) = try await URLSession.shared.data(for: req) }
        catch { throw APIError(message: "No connection. Check your internet and try again.") }
        if let http = response as? HTTPURLResponse, !(200..<300).contains(http.statusCode) {
            let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
            throw APIError(message: (obj?["message"] as? String) ?? "Something went wrong. Try again.")
        }
        return data
    }
}

func randomHex(_ bytes: Int) -> String {
    (0..<bytes).map { _ in String(format: "%02x", UInt8.random(in: 0...255)) }.joined()
}

// MARK: - Demo store (mirrors supabase/schema.sql rules)

private final class DemoBackend {
    struct RSVP: Codable { var tok: String; var name: String; var status: String; var plusOnes: Int }
    struct DItem: Codable { var id: String; var name: String; var claimedBy: String?; var tok: String? }
    struct DEvent: Codable {
        var slug, hostToken, hostName, title, details, startsAt, location, theme, rsvpStyle, chipIn: String
        var sweepEnabled: Bool
        var sweep: Sweep?
        var items: [DItem]
        var rsvps: [RSVP]
        var comments: [Comment]
    }

    private let key = "lk_demo_db"
    private var db: [String: DEvent] {
        get {
            guard let d = UserDefaults.standard.data(forKey: key) else { return [:] }
            return (try? JSONDecoder().decode([String: DEvent].self, from: d)) ?? [:]
        }
        set { UserDefaults.standard.set(try? JSONEncoder().encode(newValue), forKey: key) }
    }

    private func clean(_ s: Any?, _ n: Int) -> String {
        String(((s as? String) ?? "").split(whereSeparator: \.isWhitespace).joined(separator: " ").prefix(n))
    }
    private func get(_ slug: String) throws -> DEvent {
        guard let e = db[slug.lowercased()] else { throw APIError(message: "Event not found") }
        return e
    }
    private func requireHost(_ e: DEvent, _ token: String) throws {
        if e.hostToken != token { throw APIError(message: "Only the host can do that") }
    }
    private func addItems(_ e: inout DEvent, _ names: [String]) {
        for raw in names {
            let n = clean(raw, 40)
            if n.isEmpty || e.items.count >= 30 || e.items.contains(where: { $0.name.lowercased() == n.lowercased() }) { continue }
            e.items.append(DItem(id: randomHex(8), name: n, claimedBy: nil, tok: nil))
        }
    }

    func create(_ p: [String: Any]) throws -> Created {
        let title = clean(p["title"], 80), host = clean(p["host_name"], 40)
        if title.isEmpty { throw APIError(message: "Give your event a name") }
        if host.isEmpty { throw APIError(message: "Add your name") }
        let slug = String(randomHex(4).prefix(7)), token = randomHex(18)
        var e = DEvent(slug: slug, hostToken: token, hostName: host, title: title,
                       details: String(((p["details"] as? String) ?? "").prefix(1000)),
                       startsAt: (p["starts_at"] as? String) ?? DateParse.string(Date()),
                       location: clean(p["location"], 160), theme: (p["theme"] as? String) ?? "bbq",
                       rsvpStyle: (p["rsvp_style"] as? String) ?? "aussie", chipIn: clean(p["chip_in"], 120),
                       sweepEnabled: (p["sweep_enabled"] as? Bool) ?? false, sweep: nil, items: [], rsvps: [], comments: [])
        addItems(&e, (p["items"] as? [String]) ?? [])
        e.rsvps.append(RSVP(tok: (p["guest_token"] as? String) ?? "", name: host, status: "going", plusOnes: 0))
        var all = db; all[slug] = e; db = all
        return Created(slug: slug, hostToken: token)
    }

    func view(_ slug: String, guest: String, host: String?) throws -> EventView {
        let e = try get(slug)
        let me = e.rsvps.first { $0.tok == guest }
        return EventView(
            slug: e.slug, title: e.title, hostName: e.hostName, details: e.details, startsAt: e.startsAt,
            location: e.location, theme: e.theme, rsvpStyle: e.rsvpStyle, chipIn: e.chipIn,
            sweepEnabled: e.sweepEnabled, sweep: e.sweep, isHost: host != nil && host == e.hostToken,
            me: me.map { Guest(name: $0.name, status: $0.status, plusOnes: $0.plusOnes) },
            counts: Counts(going: e.rsvps.filter { $0.status == "going" }.reduce(0) { $0 + 1 + $1.plusOnes },
                           maybe: e.rsvps.filter { $0.status == "maybe" }.count,
                           no: e.rsvps.filter { $0.status == "no" }.count),
            guests: e.rsvps.map { Guest(name: $0.name, status: $0.status, plusOnes: $0.plusOnes) },
            items: e.items.map { Item(id: $0.id, name: $0.name, claimedBy: $0.claimedBy, mine: $0.tok != nil && $0.tok == guest) },
            comments: Array(e.comments.suffix(100)))
    }

    func rsvp(_ slug: String, guest: String, name: String, status: String, plusOnes: Int) throws {
        var e = try get(slug)
        let n = clean(name, 40)
        if n.isEmpty { throw APIError(message: "Add your name") }
        let row = RSVP(tok: guest, name: n, status: status, plusOnes: max(0, min(5, plusOnes)))
        if let i = e.rsvps.firstIndex(where: { $0.tok == guest }) { e.rsvps[i] = row } else { e.rsvps.append(row) }
        save(e)
    }

    func claim(_ slug: String, guest: String, item: String, name: String) throws {
        var e = try get(slug)
        guard let i = e.items.firstIndex(where: { $0.id == item }) else { throw APIError(message: "Item not found") }
        if e.items[i].tok == nil {
            if clean(name, 40).isEmpty { throw APIError(message: "Add your name first") }
            e.items[i].claimedBy = clean(name, 40); e.items[i].tok = guest
        } else if e.items[i].tok == guest {
            e.items[i].claimedBy = nil; e.items[i].tok = nil
        } else {
            throw APIError(message: "\(e.items[i].claimedBy ?? "Someone") is already bringing that")
        }
        save(e)
    }

    func comment(_ slug: String, name: String, body: String) throws {
        var e = try get(slug)
        let b = body.trimmingCharacters(in: .whitespacesAndNewlines)
        if clean(name, 40).isEmpty || b.isEmpty { throw APIError(message: "Add your name and a message") }
        e.comments.append(Comment(name: clean(name, 40), body: String(b.prefix(280)), createdAt: DateParse.string(Date())))
        save(e)
    }

    func update(_ slug: String, host: String, _ f: [String: Any]) throws {
        var e = try get(slug); try requireHost(e, host)
        if let v = f["title"] as? String, !clean(v, 80).isEmpty { e.title = clean(v, 80) }
        if let v = f["details"] as? String { e.details = String(v.prefix(1000)) }
        if let v = f["starts_at"] as? String { e.startsAt = v }
        if let v = f["location"] as? String { e.location = clean(v, 160) }
        if let v = f["theme"] as? String { e.theme = v }
        if let v = f["chip_in"] as? String { e.chipIn = clean(v, 120) }
        if let v = f["sweep_enabled"] as? Bool { e.sweepEnabled = v }
        if let v = f["items"] as? [String] { addItems(&e, v) }
        if let v = f["remove_item"] as? String { e.items.removeAll { $0.id == v } }
        save(e)
    }

    func sweep(_ slug: String, host: String, runners: Int) throws {
        var e = try get(slug); try requireHost(e, host)
        let names = e.rsvps.filter { $0.status == "going" }.map(\.name).shuffled()
        if names.isEmpty { throw APIError(message: "Nobody has locked in yet") }
        let n = max(2, min(40, runners))
        let nums = Array(1...n).shuffled()
        let picks = nums.enumerated().map { Sweep.Pick(runner: $0.element, name: names[$0.offset % names.count]) }.sorted { $0.runner < $1.runner }
        e.sweep = Sweep(drawnAt: DateParse.string(Date()), runners: n, picks: picks)
        save(e)
    }

    func delete(_ slug: String, host: String) throws {
        let e = try get(slug); try requireHost(e, host)
        var all = db; all[e.slug] = nil; db = all
    }

    func seedShowcase(_ slug: String, host: String, sweep: Bool) {
        guard var e = try? get(slug) else { return }
        let mates: [(String, String, Int)] = [("Sam", "going", 1), ("Mia", "going", 0), ("Jack", "going", 2), ("Priya", "going", 0),
                                              ("Tom", "maybe", 0), ("Aisha", "going", 1), ("Liam", "going", 0), ("Zoe", "no", 0)]
        for (i, m) in mates.enumerated() {
            e.rsvps.append(RSVP(tok: "guest-\(i)-showcase-token", name: m.0, status: m.1, plusOnes: m.2))
        }
        let claims = ["Sam", "Priya", "Jack"]
        for i in e.items.indices where i < claims.count {
            e.items[i].claimedBy = claims[i]; e.items[i].tok = "guest-showcase-\(i)"
        }
        e.comments = [
            Comment(name: "Sam", body: "Bringing the good snags 🌭", createdAt: DateParse.string(Date())),
            Comment(name: "Mia", body: "Who's bringing the pav? 🍰", createdAt: DateParse.string(Date())),
            Comment(name: "Jack", body: "Esky's packed. Lock it in 🔒", createdAt: DateParse.string(Date()))
        ]
        save(e)
        if sweep { try? self.sweep(slug, host: host, runners: 24) }
    }

    private func save(_ e: DEvent) { var all = db; all[e.slug] = e; db = all }
}
