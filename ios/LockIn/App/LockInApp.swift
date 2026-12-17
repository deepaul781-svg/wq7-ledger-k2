import SwiftUI

@main
struct LockInApp: App {
    @StateObject private var store = HostStore()

    var body: some Scene {
        WindowGroup {
            Group {
                // The screenshot workflow still photographs the original Events screens directly.
                if Config.shot != nil { HomeView() } else { RootView() }
            }
                .environmentObject(store)
                .tint(Brand.ink)
                .preferredColorScheme(.light)
        }
    }
}
