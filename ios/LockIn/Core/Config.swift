import Foundation

/// One place to change the name and connect the database (same values as web/config.js).
/// Leave `supabaseURL` empty to run in demo mode (events are saved on this phone only).
enum Config {
    static let appName = "LockIn"
    static let supabaseURL = "https://afvnbkomugjthqpomflr.supabase.co"
    static let supabaseAnonKey = "sb_publishable_gravxAOSHbvll-ynGZpsdw_l0zy7TR2"  // publishable key (safe to be public)
    static let siteURL = "https://deepaul781-svg.github.io/lockin-app/"  // where the website lives (must end with /)

    static var isDemo: Bool { supabaseURL.isEmpty || shot != nil || ProcessInfo.processInfo.arguments.contains("-demo") }

    /// Screenshot workflow only: `-shot home|create|event` and optional `-scrollTo byo|sweep|wall`.
    static var shot: String? { arg("-shot") }
    static var scrollTarget: String? { arg("-scrollTo") }
    private static func arg(_ name: String) -> String? {
        let a = ProcessInfo.processInfo.arguments
        guard let i = a.firstIndex(of: name), i + 1 < a.count else { return nil }
        return a[i + 1]
    }

    static func eventURL(_ slug: String) -> URL {
        URL(string: "\(siteURL)e.html?s=\(slug)")!
    }
    static func hostURL(_ slug: String, token: String) -> URL {
        URL(string: "\(siteURL)e.html?s=\(slug)#host=\(token)")!
    }
}
