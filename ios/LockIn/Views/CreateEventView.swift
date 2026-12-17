import SwiftUI

struct CreateEventView: View {
    var onCreated: (HostedEvent) -> Void

    @EnvironmentObject private var store: HostStore
    @Environment(\.dismiss) private var dismiss

    @State private var theme = Theme.all[0]
    @State private var title = ""
    @State private var date = CreateEventView.nextSaturday()
    @State private var location = ""
    @State private var hostName = ""
    @State private var details = ""
    @State private var items: [String] = Theme.all[0].items
    @State private var newItem = ""
    @State private var chipIn = ""
    @State private var sweep = false
    @State private var classic = false
    @State private var saving = false
    @State private var error: String?

    private let columns = [GridItem(.adaptive(minimum: 76, maximum: 120), spacing: 8)]

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    field("Pick a vibe") {
                        LazyVGrid(columns: columns, spacing: 8) {
                            ForEach(Theme.all) { t in
                                Button { pick(t) } label: {
                                    VStack(spacing: 4) {
                                        Text(t.emoji).font(.system(size: 26))
                                        Text(t.name).font(.caption2.weight(.bold)).multilineTextAlignment(.center).lineLimit(2)
                                    }
                                    .frame(maxWidth: .infinity, minHeight: 76)
                                    .background(t.gradient, in: RoundedRectangle(cornerRadius: 14))
                                    .overlay(RoundedRectangle(cornerRadius: 14).stroke(theme.id == t.id ? Brand.ink : .clear, lineWidth: 2))
                                }
                                .buttonStyle(.plain)
                                .accessibilityAddTraits(theme.id == t.id ? .isSelected : [])
                            }
                        }
                    }

                    field("What's on?") { input(theme.title, text: $title) }
                    field("When?") {
                        DatePicker("", selection: $date, in: Date()..., displayedComponents: [.date, .hourAndMinute])
                            .labelsHidden()
                            .environment(\.locale, Locale(identifier: "en_AU"))
                    }
                    field("Where?") { input("12 Beach Rd, Glenelg SA", text: $location) }
                    field("Your name") { input("First name is fine", text: $hostName).textContentType(.givenName) }
                    field("Anything else? (optional)") {
                        TextField("BYO drinks. Bring a chair. Dogs welcome 🐶", text: $details, axis: .vertical)
                            .lineLimit(3...6)
                            .padding(12)
                            .background(.white, in: RoundedRectangle(cornerRadius: 14))
                            .overlay(RoundedRectangle(cornerRadius: 14).stroke(Brand.silver, lineWidth: 1.5))
                    }

                    field("Who's bringing what? (optional)") {
                        HStack {
                            input("Add an item, e.g. Ice", text: $newItem).onSubmit(addItem)
                            Button("Add", action: addItem).buttonStyle(SoftButton()).frame(width: 70)
                        }
                        FlowChips(items: items) { i in items.remove(at: i) }
                    }

                    DisclosureGroup("More options") {
                        VStack(alignment: .leading, spacing: 12) {
                            input("Chip in: $20 for meat · PayID 04xx", text: $chipIn)
                            Text("Guests pay you from their own banking app. We never touch the money.")
                                .font(.caption).foregroundStyle(Brand.ink2)
                            Toggle("Cup-style sweep 🐎", isOn: $sweep)
                            Toggle("Plain buttons (Going / Maybe / Can't go)", isOn: $classic)
                        }
                        .padding(.top, 10)
                    }
                    .font(.headline)

                    if let error {
                        Text(error).font(.subheadline.weight(.semibold)).foregroundStyle(Color(hex: 0x8A5A00))
                    }

                    Button(action: create) {
                        Group {
                            if saving { ProgressView().tint(Brand.cream) } else { Text("Create invite 🎉").font(.headline) }
                        }
                        .frame(maxWidth: .infinity, minHeight: 54)
                    }
                    .buttonStyle(PrimaryButton())
                    .disabled(saving)
                    Text("Free. No account needed.").font(.caption).foregroundStyle(Brand.ink2).frame(maxWidth: .infinity)
                }
                .padding(20)
                .frame(maxWidth: 640)
                .frame(maxWidth: .infinity)
            }
            .scrollDismissesKeyboard(.interactively)
            .background(Brand.cream.ignoresSafeArea())
            .foregroundStyle(Brand.ink)
            .navigationTitle("New invite")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } } }
            .onAppear { if hostName.isEmpty { hostName = store.myName } }
        }
    }

    private func field<C: View>(_ label: String, @ViewBuilder _ content: () -> C) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(label).font(.subheadline.weight(.bold))
            content()
        }
    }

    private func input(_ placeholder: String, text: Binding<String>) -> some View {
        TextField(placeholder, text: text)
            .padding(12)
            .background(.white, in: RoundedRectangle(cornerRadius: 14))
            .overlay(RoundedRectangle(cornerRadius: 14).stroke(Brand.silver, lineWidth: 1.5))
    }

    private func pick(_ t: Theme) {
        theme = t
        items = t.items
        sweep = t.sweep
    }

    private func addItem() {
        let v = newItem.trimmingCharacters(in: .whitespaces)
        if !v.isEmpty, items.count < 30, !items.contains(where: { $0.lowercased() == v.lowercased() }) { items.append(v) }
        newItem = ""
    }

    private func create() {
        let name = hostName.trimmingCharacters(in: .whitespaces)
        guard !name.isEmpty else { error = "Add your name so mates know who's hosting"; return }
        let finalTitle = title.trimmingCharacters(in: .whitespaces).isEmpty ? theme.title : title
        saving = true; error = nil
        store.myName = name
        let e = NewEvent(title: finalTitle, hostName: name, startsAt: date, location: location, details: details,
                         theme: theme.id, items: items, chipIn: chipIn, sweepEnabled: sweep, classic: classic)
        Task {
            do {
                let r = try await API.shared.createEvent(e)
                let hosted = HostedEvent(slug: r.slug, hostToken: r.hostToken, title: finalTitle, startsAt: date, theme: theme.id)
                store.save(hosted)
                onCreated(hosted)
            } catch {
                self.error = error.localizedDescription
            }
            saving = false
        }
    }

    static func nextSaturday() -> Date {
        let cal = Calendar.current
        var comps = DateComponents(); comps.weekday = 7; comps.hour = 16
        return cal.nextDate(after: Date(), matching: comps, matchingPolicy: .nextTime) ?? Date().addingTimeInterval(86_400 * 3)
    }
}

/// Wrapping row of removable chips.
struct FlowChips: View {
    let items: [String]
    var onRemove: (Int) -> Void
    var body: some View {
        FlowLayout(spacing: 8) {
            ForEach(Array(items.enumerated()), id: \.offset) { i, item in
                HStack(spacing: 6) {
                    Text(item).font(.subheadline.weight(.semibold))
                    Button { onRemove(i) } label: { Image(systemName: "xmark").font(.caption2.weight(.bold)) }
                        .accessibilityLabel("Remove \(item)")
                }
                .padding(.horizontal, 12).padding(.vertical, 7)
                .background(Brand.silver2, in: Capsule())
            }
        }
    }
}

struct FlowLayout: Layout {
    var spacing: CGFloat = 8
    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let maxW = proposal.width ?? .infinity
        var x: CGFloat = 0, y: CGFloat = 0, rowH: CGFloat = 0, widest: CGFloat = 0
        for s in subviews {
            let sz = s.sizeThatFits(.unspecified)
            if x + sz.width > maxW, x > 0 { x = 0; y += rowH + spacing; rowH = 0 }
            x += sz.width + spacing; rowH = max(rowH, sz.height); widest = max(widest, x)
        }
        return CGSize(width: min(widest, maxW), height: y + rowH)
    }
    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        var x = bounds.minX, y = bounds.minY, rowH: CGFloat = 0
        for s in subviews {
            let sz = s.sizeThatFits(.unspecified)
            if x + sz.width > bounds.maxX, x > bounds.minX { x = bounds.minX; y += rowH + spacing; rowH = 0 }
            s.place(at: CGPoint(x: x, y: y), proposal: ProposedViewSize(sz))
            x += sz.width + spacing; rowH = max(rowH, sz.height)
        }
    }
}
