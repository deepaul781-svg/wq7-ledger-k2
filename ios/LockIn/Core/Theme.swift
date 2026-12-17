import SwiftUI

struct Theme: Identifiable, Hashable {
    let id: String
    let name: String
    let emoji: String
    let colors: [Color]
    let title: String
    let items: [String]
    var sweep = false

    static let all: [Theme] = [
        Theme(id: "bbq", name: "Backyard BBQ", emoji: "🔥", colors: [Color(hex: 0xFFF4E0), Color(hex: 0xFFD9AE)], title: "Arvo BBQ at mine", items: ["Snags", "Bread", "Tomato sauce", "Ice", "Salad", "Drinks for the esky"]),
        Theme(id: "footy", name: "Footy Finals", emoji: "🏉", colors: [Color(hex: 0xEEF8F0), Color(hex: 0xBFE5C9)], title: "Grand Final Day", items: ["Pies", "Sausage rolls", "Chips & dips", "Ice", "Drinks"]),
        Theme(id: "cup", name: "Cup Day", emoji: "🐎", colors: [Color(hex: 0xF5F7FA), Color(hex: 0xCDE2F4)], title: "Melbourne Cup Lunch", items: ["Bubbles", "Sandwiches", "Grazing board", "Ice"], sweep: true),
        Theme(id: "chrissy", name: "Chrissy Drinks", emoji: "🎄", colors: [Color(hex: 0xFFFBF0), Color(hex: 0xCFEEDB)], title: "Chrissy Drinks", items: ["Prawns", "Pav", "Ham", "Bon bons", "Ice"]),
        Theme(id: "beach", name: "Beach Day", emoji: "🏖️", colors: [Color(hex: 0xFFFFFF), Color(hex: 0xC6EBF1)], title: "Beach Day", items: ["Esky", "Snacks", "Sunscreen", "Beach cricket set", "Umbrella"]),
        Theme(id: "house", name: "House Party", emoji: "🎉", colors: [Color(hex: 0xEAF4FC), Color(hex: 0xD3F0E0)], title: "House Party", items: ["Drinks", "Chips", "Speaker", "Ice"]),
        Theme(id: "knockoffs", name: "Knock-offs", emoji: "🍻", colors: [Color(hex: 0xFFF9E8), Color(hex: 0xF5E2A6)], title: "Friday Knock-offs", items: []),
        Theme(id: "bday", name: "Birthday", emoji: "🎂", colors: [Color(hex: 0xFFFDF8), Color(hex: 0xDCE9F8)], title: "Birthday Drinks", items: ["Cake", "Candles", "Drinks", "Snacks"])
    ]

    static func of(_ id: String) -> Theme { all.first { $0.id == id } ?? all[0] }

    var gradient: LinearGradient { LinearGradient(colors: colors, startPoint: .topLeading, endPoint: .bottomTrailing) }
}

enum Brand {
    static let ink = Color(hex: 0x1E4D3F)
    static let ink2 = Color(hex: 0x4E7568)
    static let cream = Color(hex: 0xFBF8F1)
    static let silver = Color(hex: 0xD9DEE3)
    static let silver2 = Color(hex: 0xEEF1F4)
    static let blue = Color(hex: 0xCFE3F5)
    static let mint = Color(hex: 0xD3F0E0)
    static let sun = Color(hex: 0xFFF3CF)
    static let ivory = Color(hex: 0xF8F5ED)
}

extension Color {
    init(hex: UInt32) {
        self.init(.sRGB,
                  red: Double((hex >> 16) & 0xFF) / 255,
                  green: Double((hex >> 8) & 0xFF) / 255,
                  blue: Double(hex & 0xFF) / 255,
                  opacity: 1)
    }
}

extension Font {
    static func display(_ size: CGFloat) -> Font { .system(size: size, weight: .heavy, design: .rounded) }
}
