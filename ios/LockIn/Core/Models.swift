import Foundation

struct EventView: Codable, Equatable {
    var slug: String
    var title: String
    var hostName: String
    var details: String
    var startsAt: String
    var location: String
    var theme: String
    var rsvpStyle: String
    var chipIn: String
    var sweepEnabled: Bool
    var sweep: Sweep?
    var isHost: Bool
    var me: Guest?
    var counts: Counts
    var guests: [Guest]
    var items: [Item]
    var comments: [Comment]

    var date: Date { DateParse.iso(startsAt) ?? Date() }
    var themeInfo: Theme { Theme.of(theme) }
    var labels: RSVPLabels { rsvpStyle == "classic" ? .classic : .aussie }
}

struct Counts: Codable, Equatable { var going: Int; var maybe: Int; var no: Int }

struct Guest: Codable, Equatable, Hashable {
    var name: String
    var status: String
    var plusOnes: Int
}

struct Item: Codable, Equatable, Identifiable {
    var id: String
    var name: String
    var claimedBy: String?
    var mine: Bool
}

struct Comment: Codable, Equatable, Hashable {
    var name: String
    var body: String
    var createdAt: String
}

struct Sweep: Codable, Equatable {
    var drawnAt: String
    var runners: Int
    var picks: [Pick]
    struct Pick: Codable, Equatable, Hashable { var runner: Int; var name: String }
}

struct Created: Codable { var slug: String; var hostToken: String }

struct NewEvent {
    var title: String
    var hostName: String
    var startsAt: Date
    var location: String
    var details: String
    var theme: String
    var items: [String]
    var chipIn: String
    var sweepEnabled: Bool
    var classic: Bool
}

struct RSVPLabels {
    let going, maybe, no, goingShort: String
    static let aussie = RSVPLabels(going: "Lock it in 🔒", maybe: "Nah yeah, maybe 🤔", no: "Yeah nah 😢", goingShort: "locked in")
    static let classic = RSVPLabels(going: "Going ✅", maybe: "Maybe", no: "Can't go", goingShort: "going")
}

enum DateParse {
    private static let plain: ISO8601DateFormatter = {
        let f = ISO8601DateFormatter(); f.formatOptions = [.withInternetDateTime]; return f
    }()
    private static let fractional: ISO8601DateFormatter = {
        let f = ISO8601DateFormatter(); f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]; return f
    }()
    static func iso(_ s: String) -> Date? { plain.date(from: s) ?? fractional.date(from: s) }
    static func string(_ d: Date) -> String { plain.string(from: d) }
}

extension Date {
    var aussieLong: String {
        formatted(.dateTime.weekday(.wide).day().month(.wide).hour().minute().locale(Locale(identifier: "en_AU")))
    }
    var aussieShort: String {
        formatted(.dateTime.weekday(.abbreviated).day().month(.abbreviated).hour().minute().locale(Locale(identifier: "en_AU")))
    }
}
