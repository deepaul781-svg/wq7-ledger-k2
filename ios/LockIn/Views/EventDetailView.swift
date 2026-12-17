import SwiftUI
import UIKit

struct EventDetailView: View {
    let hosted: HostedEvent

    @EnvironmentObject private var store: HostStore
    @Environment(\.dismiss) private var dismiss
    @Environment(\.openURL) private var openURL
    @Environment(\.horizontalSizeClass) private var hSize

    @State private var event: EventView?
    @State private var loadError: String?
    @State private var toast: String?
    @State private var format: InviteCardView.Format = .story
    @State private var cardImage: UIImage?
    @State private var newItem = ""
    @State private var comment = ""
    @State private var chipIn = ""
    @State private var runners = 24
    @State private var confirmDelete = false
    @State private var busy = false

    var body: some View {
        ScrollViewReader { proxy in
        ScrollView {
            if let e = event {
                content(e)
            } else if let loadError {
                VStack(spacing: 12) {
                    Text("😕").font(.system(size: 44))
                    Text(loadError).multilineTextAlignment(.center)
                    Button("Try again") { Task { await load() } }.buttonStyle(SoftButton()).frame(width: 160)
                }
                .padding(.top, 80)
            } else {
                ProgressView().padding(.top, 120)
            }
        }
        .background(Brand.cream.ignoresSafeArea())
        .foregroundStyle(Brand.ink)
        .navigationTitle(event?.title ?? hosted.title)
        .navigationBarTitleDisplayMode(.inline)
        .refreshable { await load() }
        .task {
            await load()
            // keep it fresh while open
            while !Task.isCancelled {
                try? await Task.sleep(for: .seconds(20))
                if !busy { await load() }
            }
        }
        .overlay(alignment: .bottom) {
            if let toast {
                Text(toast)
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(Brand.cream)
                    .padding(.horizontal, 16).padding(.vertical, 12)
                    .background(Brand.ink, in: RoundedRectangle(cornerRadius: 14))
                    .padding(.bottom, 20)
                    .transition(.move(edge: .bottom).combined(with: .opacity))
            }
        }
        .task(id: event?.slug) {
            guard event != nil, let target = Config.scrollTarget else { return }
            try? await Task.sleep(for: .seconds(1))
            withAnimation { proxy.scrollTo(target, anchor: .top) }
        }
        }
        .confirmationDialog("Delete this event for everyone?", isPresented: $confirmDelete, titleVisibility: .visible) {
            Button("Delete event", role: .destructive) { Task { await deleteEvent() } }
        } message: {
            Text("All RSVPs and messages will be removed. This can't be undone.")
        }
    }

    // MARK: layout

    private var wide: Bool { hSize == .regular }

    /// iPhone (and narrow iPad windows): one column. iPad full/large windows: card on the left, details on the right.
    @ViewBuilder
    private func content(_ e: EventView) -> some View {
        Group {
            if wide {
                HStack(alignment: .top, spacing: 24) {
                    VStack(spacing: 14) {
                        cardSection(e)
                        shareSection(e)
                    }
                    .frame(minWidth: 320, idealWidth: 380, maxWidth: 400)
                    VStack(spacing: 14) {
                        guestsSection(e).id("guests")
                        byoSection(e).id("byo")
                        sweepSection(e).id("sweep")
                        wallSection(e).id("wall")
                        hostSection(e)
                    }
                    .frame(maxWidth: 620)
                    .padding(.top, 8)
                }
                .padding(.horizontal, 24)
                .frame(maxWidth: 1100)
            } else {
                VStack(spacing: 14) {
                    cardSection(e)
                    shareSection(e)
                    guestsSection(e).id("guests")
                    byoSection(e).id("byo")
                    sweepSection(e).id("sweep")
                    wallSection(e).id("wall")
                    hostSection(e)
                }
                .padding(.horizontal, 18)
                .frame(maxWidth: 640)
            }
        }
        .frame(maxWidth: .infinity)
        .padding(.bottom, 30)
        .onChange(of: format) { _, _ in renderCard() }
    }

    @ViewBuilder
    private func cardSection(_ e: EventView) -> some View {
        ResponsiveCard(event: e, format: format, maxWidth: wide ? 380 : 340)
            .padding(.top, 8)
        Picker("Card size", selection: $format) {
            ForEach(InviteCardView.Format.allCases) { Text($0.rawValue).tag($0) }
        }
        .pickerStyle(.segmented)
    }

    @ViewBuilder
    private func shareSection(_ e: EventView) -> some View {
        CardBox(title: "Send it to the group chat") {
            ShareLink(item: Config.eventURL(e.slug),
                      message: Text("You're invited to \(e.title) \(e.themeInfo.emoji) \(e.date.aussieShort). Tap to RSVP:")) {
                Label("Share invite link", systemImage: "square.and.arrow.up").font(.headline).frame(maxWidth: .infinity, minHeight: 50)
            }
            .buttonStyle(PrimaryButton())
            HStack(spacing: 10) {
                Button { openWhatsApp(e) } label: { Text("WhatsApp") }.buttonStyle(SoftButton(fill: Color(hex: 0xDDF7E6)))
                Button { UIPasteboard.general.url = Config.eventURL(e.slug); show("Link copied 👍") } label: { Text("Copy link") }.buttonStyle(SoftButton())
            }
            if let img = cardImage {
                ShareLink(item: Image(uiImage: img), preview: SharePreview(e.title, image: Image(uiImage: img))) {
                    Label("Share card image 📸", systemImage: "photo").frame(maxWidth: .infinity)
                }
                .buttonStyle(SoftButton(fill: Brand.mint))
            }
            Text("Guests RSVP from the link on any phone. No app needed.").font(.caption).foregroundStyle(Brand.ink2)
        }
    }

    @ViewBuilder
    private func guestsSection(_ e: EventView) -> some View {
        CardBox(title: "Who's coming") {
            HStack(spacing: 8) {
                stat("\(e.counts.going)", e.rsvpStyle == "classic" ? "going" : "locked in")
                stat("\(e.counts.maybe)", "maybe")
                stat("\(e.counts.no)", "can't")
            }
            let going = e.guests.filter { $0.status == "going" }
            if !going.isEmpty {
                FlowLayout(spacing: 8) {
                    ForEach(going, id: \.self) { g in
                        Text(g.plusOnes > 0 ? "\(g.name) +\(g.plusOnes)" : g.name)
                            .font(.subheadline.weight(.semibold))
                            .padding(.horizontal, 12).padding(.vertical, 6)
                            .background(Brand.mint, in: Capsule())
                    }
                }
            }
            let maybe = e.guests.filter { $0.status == "maybe" }.map(\.name)
            if !maybe.isEmpty { Text("Maybe: \(maybe.joined(separator: ", "))").font(.subheadline) }
            let no = e.guests.filter { $0.status == "no" }.map(\.name)
            if !no.isEmpty { Text("Can't make it: \(no.joined(separator: ", "))").font(.subheadline).foregroundStyle(Brand.ink2) }
        }
    }

    @ViewBuilder
    private func byoSection(_ e: EventView) -> some View {
        CardBox(title: "Who's bringing what") {
            ForEach(e.items) { item in
                HStack {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(item.name).font(.headline)
                        if let who = item.claimedBy { Text("\(who)\(item.mine ? " (you)" : "") is on it").font(.caption).foregroundStyle(Brand.ink2) }
                    }
                    Spacer()
                    Button(item.mine ? "✓ Mine" : item.claimedBy == nil ? "I'll bring it" : "Taken") {
                        run { try await API.shared.claim(e.slug, item: item.id, name: store.myName.isEmpty ? e.hostName : store.myName) }
                    }
                    .font(.caption.weight(.bold))
                    .buttonStyle(.bordered)
                    .disabled(item.claimedBy != nil && !item.mine)
                    Button { run { try await API.shared.update(e.slug, hostToken: hosted.hostToken, ["remove_item": item.id]) } } label: {
                        Image(systemName: "xmark")
                    }
                    .buttonStyle(.borderless)
                    .accessibilityLabel("Remove \(item.name)")
                }
                Divider()
            }
            HStack {
                TextField("Add an item", text: $newItem)
                    .padding(10)
                    .background(Brand.silver2, in: RoundedRectangle(cornerRadius: 12))
                    .onSubmit(addItem)
                Button("Add", action: addItem).buttonStyle(SoftButton()).frame(width: 70)
            }
        }
    }

    @ViewBuilder
    private func sweepSection(_ e: EventView) -> some View {
        CardBox(title: "🐎 The sweep") {
            Toggle("Show a Cup-style sweep", isOn: Binding(
                get: { e.sweepEnabled },
                set: { v in run { try await API.shared.update(e.slug, hostToken: hosted.hostToken, ["sweep_enabled": v]) } }))
            if e.sweepEnabled {
                if let s = e.sweep {
                    LazyVGrid(columns: [GridItem(.adaptive(minimum: 130), spacing: 8)], spacing: 8) {
                        ForEach(s.picks, id: \.self) { p in
                            HStack(spacing: 6) {
                                Text("\(p.runner)").font(.caption.weight(.heavy)).frame(width: 26, height: 26).background(.white, in: Circle())
                                Text(p.name).font(.subheadline).lineLimit(1)
                                Spacer(minLength: 0)
                            }
                            .padding(8)
                            .background(Brand.silver2, in: RoundedRectangle(cornerRadius: 10))
                        }
                    }
                }
                Stepper("Runners: \(runners)", value: $runners, in: 2...40)
                Button(e.sweep == nil ? "Draw the sweep" : "Redraw") {
                    run { try await API.shared.drawSweep(e.slug, hostToken: hosted.hostToken, runners: runners) }
                }
                .buttonStyle(SoftButton(fill: Brand.mint))
                Text("Everyone locked in gets a horse. Money stays offline 😉").font(.caption).foregroundStyle(Brand.ink2)
            }
        }
    }

    @ViewBuilder
    private func wallSection(_ e: EventView) -> some View {
        CardBox(title: "The hype wall") {
            if e.comments.isEmpty {
                Text("Nothing yet. Get it going 🎉").foregroundStyle(Brand.ink2)
            }
            ForEach(e.comments, id: \.self) { c in
                VStack(alignment: .leading, spacing: 2) {
                    Text(c.name).font(.caption.weight(.bold))
                    Text(c.body)
                }
                .padding(10)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(Brand.silver2, in: RoundedRectangle(cornerRadius: 14))
            }
            HStack {
                TextField("Say something…", text: $comment)
                    .padding(10)
                    .background(Brand.silver2, in: RoundedRectangle(cornerRadius: 12))
                    .onSubmit(postComment)
                Button("Post", action: postComment).buttonStyle(PrimaryButton()).frame(height: 44)
            }
        }
    }

    @ViewBuilder
    private func hostSection(_ e: EventView) -> some View {
        CardBox(title: "Host tools 🛠️") {
            Text("Chip in").font(.subheadline.weight(.bold))
            HStack {
                TextField("$20 for meat · PayID 04xx", text: $chipIn)
                    .padding(10)
                    .background(Brand.silver2, in: RoundedRectangle(cornerRadius: 12))
                Button("Save") { run({ try await API.shared.update(e.slug, hostToken: hosted.hostToken, ["chip_in": chipIn]) }, done: "Saved") }
                    .buttonStyle(SoftButton()).frame(width: 74)
            }
            Text("Guests pay you from their own banking app.").font(.caption).foregroundStyle(Brand.ink2)
            Divider().padding(.vertical, 4)
            Button {
                UIPasteboard.general.url = Config.hostURL(e.slug, token: hosted.hostToken)
                show("Host link copied 🔑")
            } label: { Label("Copy private host link", systemImage: "key") }
                .buttonStyle(SoftButton())
            Text("Lets you manage this party on the website from any device. Keep it to yourself.").font(.caption).foregroundStyle(Brand.ink2)
            Button("Delete event") { confirmDelete = true }
                .buttonStyle(SoftButton())
                .foregroundStyle(Color(hex: 0x8A5A00))
        }
    }

    private func stat(_ n: String, _ label: String) -> some View {
        VStack(spacing: 0) {
            Text(n).font(.display(26))
            Text(label).font(.caption.weight(.semibold)).foregroundStyle(Brand.ink2)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 8)
        .background(Brand.silver2, in: RoundedRectangle(cornerRadius: 14))
    }

    // MARK: actions

    private func load() async {
        do {
            let e = try await API.shared.getEvent(hosted.slug, hostToken: hosted.hostToken)
            let first = event == nil
            if e != event {
                event = e
                renderCard()
            }
            if first {
                chipIn = e.chipIn
                runners = e.sweep?.runners ?? 24
            }
            loadError = nil
            store.save(HostedEvent(slug: hosted.slug, hostToken: hosted.hostToken, title: e.title, startsAt: e.date, theme: e.theme))
        } catch {
            if event == nil { loadError = error.localizedDescription }
            if error.localizedDescription == "Event not found" { store.remove(hosted.slug) }
        }
    }

    private func renderCard() {
        guard let e = event else { return }
        cardImage = InviteCardView.render(e, format: format)
    }

    private func run(_ action: @escaping () async throws -> Void, done: String? = nil) {
        guard !busy else { return }
        busy = true
        Task {
            do {
                try await action()
                if let done { show(done) }
            } catch {
                show(error.localizedDescription)
            }
            await load()
            busy = false
        }
    }

    private func addItem() {
        guard let e = event else { return }
        let v = newItem.trimmingCharacters(in: .whitespaces)
        guard !v.isEmpty else { return }
        newItem = ""
        run { try await API.shared.update(e.slug, hostToken: hosted.hostToken, ["items": [v]]) }
    }

    private func postComment() {
        guard let e = event else { return }
        let body = comment.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !body.isEmpty else { return }
        comment = ""
        let name = store.myName.isEmpty ? e.hostName : store.myName
        run { try await API.shared.comment(e.slug, name: name, body: body) }
    }

    private func openWhatsApp(_ e: EventView) {
        let text = "You're invited to \(e.title) \(e.themeInfo.emoji) \(e.date.aussieShort). Tap to RSVP: \(Config.eventURL(e.slug).absoluteString)"
        var comps = URLComponents(string: "https://wa.me/")!
        comps.queryItems = [URLQueryItem(name: "text", value: text)]
        if let url = comps.url { openURL(url) }
    }

    private func deleteEvent() async {
        do {
            try await API.shared.delete(hosted.slug, hostToken: hosted.hostToken)
            store.remove(hosted.slug)
            dismiss()
        } catch {
            show(error.localizedDescription)
        }
    }

    private func show(_ message: String) {
        withAnimation { toast = message }
        Task {
            try? await Task.sleep(for: .seconds(2.5))
            withAnimation { if toast == message { toast = nil } }
        }
    }
}
