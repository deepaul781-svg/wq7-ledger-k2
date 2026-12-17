import SwiftUI

/// The app's front door: the royal guest book experience first, the original party-invite tools under Events.
/// On iPad the tabs become a sidebar where the system supports it; every screen adapts to the window it's given.
struct RootView: View {
    enum Section: String, CaseIterable, Identifiable {
        case home, book, designs, drafts, events
        var id: String { rawValue }
        var title: String {
            switch self {
            case .home: "Home"
            case .book: "Guest Book"
            case .designs: "Designs"
            case .drafts: "My Drafts"
            case .events: "Events"
            }
        }
        var symbol: String {
            switch self {
            case .home: "house"
            case .book: "book.closed"
            case .designs: "rectangle.grid.2x2"
            case .drafts: "envelope.open"
            case .events: "party.popper"
            }
        }
        var page: String? {
            switch self {
            case .home: "lux/home-royal.html"
            case .book: "lux/book.html"
            case .designs: "lux/catalog.html"
            case .drafts: "lux/host.html"
            case .events: nil
            }
        }
    }

    // `-tab book` on launch (simulator checks) opens a given tab; it comes in through UserDefaults' argument domain.
    @State private var selection: Section = Section(rawValue: UserDefaults.standard.string(forKey: "tab") ?? "") ?? .home
    @State private var reload: [Section: Int] = [:]

    var body: some View {
        TabView(selection: tapAgainResets) {
            ForEach(Section.allCases) { s in
                screen(for: s)
                    .tabItem { Label(s.title, systemImage: s.symbol) }
                    .tag(s)
                    .accessibilityIdentifier("tab-\(s.rawValue)")
            }
        }
        .modifier(SidebarOnIPad())
        .background(Brand.ivory)
    }

    @ViewBuilder private func screen(for s: Section) -> some View {
        if let page = s.page {
            StudioWebView(start: page, reloadToken: reload[s, default: 0])
                .background(Brand.ivory)
        } else {
            HomeView()
        }
    }

    /// Selecting the tab you're already on takes it back to its first page.
    private var tapAgainResets: Binding<Section> {
        Binding(get: { selection }, set: { new in
            if new == selection { reload[new, default: 0] += 1 }
            selection = new
        })
    }
}

private struct SidebarOnIPad: ViewModifier {
    func body(content: Content) -> some View {
        if #available(iOS 18.0, *) { content.tabViewStyle(.sidebarAdaptable) } else { content }
    }
}
