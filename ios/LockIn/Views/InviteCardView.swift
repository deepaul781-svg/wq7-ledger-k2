import SwiftUI
import UIKit

/// The invitation card. Drawn at a base width of 360pt; exported at 3x (1080px wide).
struct InviteCardView: View {
    enum Format: String, CaseIterable, Identifiable {
        case story = "Story (9:16)", post = "Post (4:5)"
        var id: String { rawValue }
        var ratio: CGFloat { self == .story ? 16.0 / 9.0 : 5.0 / 4.0 }
    }

    let event: EventView
    var format: Format = .story
    var width: CGFloat = 360

    private var u: CGFloat { width / 360 }
    private var theme: Theme { event.themeInfo }

    var body: some View {
        ZStack {
            theme.gradient
            floaters
            VStack(spacing: 0) {
                if format == .story {
                    Text("🔒 \(Config.appName)").font(.system(size: 15 * u, weight: .heavy, design: .rounded)).padding(.top, 34 * u)
                    Spacer(minLength: 10 * u)
                } else {
                    Spacer(minLength: 16 * u)
                }
                panel
                Spacer(minLength: 10 * u)
                Text("Tap the link to RSVP").font(.system(size: 19 * u, weight: .heavy, design: .rounded))
                if format == .story {
                    Text("\(Config.appName) · free party invites").font(.system(size: 12 * u, weight: .semibold)).opacity(0.7).padding(.top, 4 * u)
                }
                Spacer().frame(height: (format == .story ? 50 : 20) * u)
            }
            .padding(.horizontal, 24 * u)
        }
        .foregroundStyle(Brand.ink)
        .frame(width: width, height: width * format.ratio)
        .clipped()
    }

    private var panel: some View {
        VStack(spacing: 10 * u) {
            Text("YOU'RE INVITED").font(.system(size: 12 * u, weight: .bold)).tracking(2.5 * u)
            Text(theme.emoji).font(.system(size: 54 * u))
            Text(event.title)
                .font(.system(size: 36 * u, weight: .heavy, design: .rounded))
                .multilineTextAlignment(.center)
                .lineLimit(3)
                .minimumScaleFactor(0.5)
            VStack(spacing: 4 * u) {
                Text("🗓 \(event.date.aussieLong)").font(.system(size: 15 * u, weight: .semibold))
                if !event.location.isEmpty {
                    Text("📍 \(event.location)").font(.system(size: 14 * u, weight: .medium)).lineLimit(2)
                }
                Text("Hosted by \(event.hostName)").font(.system(size: 13 * u)).opacity(0.75)
            }
            .multilineTextAlignment(.center)
            if event.counts.going > 1 {
                Text("🔥 \(event.counts.going) mates locked in")
                    .font(.system(size: 14 * u, weight: .bold))
                    .foregroundStyle(Brand.cream)
                    .padding(.horizontal, 14 * u).padding(.vertical, 8 * u)
                    .background(Brand.ink, in: Capsule())
                    .padding(.top, 4 * u)
            }
        }
        .padding(.vertical, 26 * u)
        .padding(.horizontal, 18 * u)
        .frame(maxWidth: .infinity)
        .background(Color.white.opacity(0.9), in: RoundedRectangle(cornerRadius: 20 * u, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 20 * u, style: .continuous).stroke(Brand.silver, lineWidth: 1 * u))
        .shadow(color: Brand.ink.opacity(0.15), radius: 16 * u, y: 6 * u)
    }

    private var floaters: some View {
        GeometryReader { g in
            let spots: [(CGFloat, CGFloat, CGFloat, Double)] = [(0.12, 0.07, 52, -15), (0.88, 0.15, 42, 18), (0.1, 0.62, 38, 12), (0.9, 0.8, 58, -12), (0.15, 0.92, 34, 6)]
            ForEach(0..<spots.count, id: \.self) { i in
                Text(theme.emoji)
                    .font(.system(size: spots[i].2 * u))
                    .rotationEffect(.degrees(spots[i].3))
                    .opacity(0.16)
                    .position(x: g.size.width * spots[i].0, y: g.size.height * spots[i].1)
            }
        }
    }

    /// High-res PNG-ready image for sharing (1080px wide).
    @MainActor
    static func render(_ event: EventView, format: Format) -> UIImage? {
        let renderer = ImageRenderer(content: InviteCardView(event: event, format: format, width: 360))
        renderer.scale = 3
        return renderer.uiImage
    }
}

/// Shows the invitation card at whatever width the screen or window allows (up to `maxWidth`),
/// keeping its proportions. Shrinks on small phones, grows on iPad, and follows window resizing.
struct ResponsiveCard: View {
    let event: EventView
    var format: InviteCardView.Format
    var maxWidth: CGFloat = 360

    var body: some View {
        GeometryReader { g in
            InviteCardView(event: event, format: format, width: g.size.width)
                .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
                .shadow(color: Brand.ink.opacity(0.12), radius: 14, y: 6)
        }
        .aspectRatio(1 / format.ratio, contentMode: .fit)
        .frame(maxWidth: maxWidth)
        .frame(maxWidth: .infinity)
    }
}
