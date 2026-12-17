import SwiftUI

struct HomeView: View {
    @EnvironmentObject private var store: HostStore
    @State private var path: [HostedEvent] = []
    @State private var creating = false
    @Environment(\.horizontalSizeClass) private var hSize

    var body: some View {
        NavigationStack(path: $path) {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    if Config.isDemo && Config.shot == nil {
                        Text("Demo mode: events are saved on this phone only until the database is connected.")
                            .font(.footnote)
                            .padding(12)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .background(Brand.sun, in: RoundedRectangle(cornerRadius: 14))
                    }

                    VStack(spacing: 10) {
                        Text("🔥🏉🐎🎄🏖️").font(.system(size: 30))
                        Text("Party invites,\nAussie style.")
                            .font(.display(hSize == .regular ? 52 : 36))
                            .multilineTextAlignment(.center)
                        Text("Make an invite in 30 seconds. Drop the link in the group chat. Mates tap **Lock it in**, no app needed.")
                            .font(.subheadline)
                            .foregroundStyle(Brand.ink2)
                            .multilineTextAlignment(.center)
                    }
                    .frame(maxWidth: .infinity)
                    .padding(.top, 8)

                    Button { creating = true } label: {
                        Label("Make an invite", systemImage: "plus")
                            .font(.headline)
                            .frame(maxWidth: .infinity, minHeight: 54)
                    }
                    .buttonStyle(PrimaryButton())

                    if !store.upcoming.isEmpty {
                        section("You're hosting", store.upcoming)
                    }
                    if !store.past.isEmpty {
                        section("Past parties", store.past)
                    }
                    if store.events.isEmpty {
                        VStack(spacing: 6) {
                            Text("🥳").font(.system(size: 44))
                            Text("No parties yet").font(.headline)
                            Text("Your invites will show up here.").font(.subheadline).foregroundStyle(Brand.ink2)
                        }
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 30)
                    }

                    Text("An **aulxapps** app · Made in Australia 🇦🇺")
                        .font(.caption)
                        .foregroundStyle(Brand.ink2)
                        .frame(maxWidth: .infinity)
                        .padding(.top, 12)
                }
                .padding(20)
                .frame(maxWidth: 760)
                .frame(maxWidth: .infinity)
            }
            .background(Brand.cream.ignoresSafeArea())
            .foregroundStyle(Brand.ink)
            .navigationTitle(Config.appName)
            .navigationBarTitleDisplayMode(.inline)
            .navigationDestination(for: HostedEvent.self) { e in
                EventDetailView(hosted: e)
            }
            .task {
                guard let shot = Config.shot, path.isEmpty, store.events.isEmpty || shot != "home" else { return }
                @MainActor func make(_ title: String, _ theme: String, days: Double, items: [String], sweep: Bool = false) async -> HostedEvent? {
                    let day = Calendar.current.date(byAdding: .day, value: Int(days), to: Calendar.current.startOfDay(for: Date()))!
                    let e = NewEvent(title: title, hostName: "Deep", startsAt: Calendar.current.date(bySettingHour: 16, minute: 0, second: 0, of: day)!,
                                     location: "12 Beach Rd, Glenelg SA", details: "BYO drinks. Bring a chair 🪑 Dogs welcome 🐶",
                                     theme: theme, items: items, chipIn: "$20 for meat · PayID 0400 000 000",
                                     sweepEnabled: sweep, classic: false)
                    guard let r = try? await API.shared.createEvent(e) else { return nil }
                    API.shared.seedShowcase(r.slug, hostToken: r.hostToken, sweep: sweep)
                    let h = HostedEvent(slug: r.slug, hostToken: r.hostToken, title: title, startsAt: e.startsAt, theme: theme)
                    store.save(h)
                    return h
                }
                switch shot {
                case "home":
                    _ = await make("Melbourne Cup Lunch", "cup", days: 9, items: ["Bubbles"], sweep: true)
                    _ = await make("Chrissy Drinks", "chrissy", days: 6, items: ["Prawns"])
                    _ = await make("Grand Final Day", "footy", days: 4, items: ["Pies"])
                    _ = await make("Arvo BBQ at Deep's", "bbq", days: 2, items: ["Snags"])
                case "create":
                    creating = true
                default:
                    if let h = await make("Arvo BBQ at Deep's", "bbq", days: 3,
                                          items: ["Snags", "Ice", "Salad", "Tomato sauce", "Bread", "Esky drinks"], sweep: true) {
                        path.append(h)
                    }
                }
            }
            .sheet(isPresented: $creating) {
                CreateEventView { created in
                    creating = false
                    path.append(created)
                }
                .environmentObject(store)
            }
        }
    }

    private func section(_ title: String, _ list: [HostedEvent]) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(title).font(.display(20))
            LazyVGrid(columns: [GridItem(.adaptive(minimum: 300), spacing: 10)], spacing: 10) {
            ForEach(list) { e in
                NavigationLink(value: e) {
                    HStack(spacing: 12) {
                        Text(Theme.of(e.theme).emoji)
                            .font(.system(size: 26))
                            .frame(width: 48, height: 48)
                            .background(Theme.of(e.theme).gradient, in: RoundedRectangle(cornerRadius: 14))
                        VStack(alignment: .leading, spacing: 2) {
                            Text(e.title).font(.headline).lineLimit(1)
                            Text(e.startsAt.aussieShort).font(.subheadline).foregroundStyle(Brand.ink2)
                        }
                        Spacer()
                        Image(systemName: "chevron.right").foregroundStyle(Brand.silver)
                    }
                    .padding(12)
                    .background(.white, in: RoundedRectangle(cornerRadius: 18))
                    .overlay(RoundedRectangle(cornerRadius: 18).stroke(Brand.silver))
                }
                .buttonStyle(.plain)
            }
            }
        }
    }
}

struct PrimaryButton: ButtonStyle {
    var color: Color = Brand.ink
    var text: Color = Brand.cream
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .foregroundStyle(text)
            .padding(.horizontal, 14)
            .background(color, in: RoundedRectangle(cornerRadius: 16))
            .scaleEffect(configuration.isPressed ? 0.98 : 1)
            .opacity(configuration.isPressed ? 0.9 : 1)
    }
}

struct SoftButton: ButtonStyle {
    var fill: Color = .white
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.subheadline.weight(.bold))
            .foregroundStyle(Brand.ink)
            .frame(maxWidth: .infinity, minHeight: 46)
            .padding(.horizontal, 10)
            .background(fill, in: RoundedRectangle(cornerRadius: 14))
            .overlay(RoundedRectangle(cornerRadius: 14).stroke(Brand.silver, lineWidth: fill == .white ? 1.5 : 0))
            .scaleEffect(configuration.isPressed ? 0.98 : 1)
    }
}

/// White rounded section used on every screen.
struct CardBox<Content: View>: View {
    var title: String?
    @ViewBuilder var content: Content
    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            if let title { Text(title).font(.display(20)) }
            content
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(.white, in: RoundedRectangle(cornerRadius: 22))
        .overlay(RoundedRectangle(cornerRadius: 22).stroke(Brand.silver))
    }
}
