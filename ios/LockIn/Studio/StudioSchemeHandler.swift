import Foundation
import WebKit

/// Serves the bundled LockIn studio site (copied into the app at build time as `Site/`) under
/// `lockin-studio://app/...`, so the guest book, designs and drafts run fully offline with a real origin:
/// ES modules, the import map and browser storage all behave as they do on the website.
/// Nothing is fetched from the network.
final class StudioSchemeHandler: NSObject, WKURLSchemeHandler {
    static let scheme = "lockin-studio"
    static let host = "app"
    static let shared = StudioSchemeHandler()

    /// Where the site lives inside the app bundle.
    let root: URL

    init(root: URL? = nil) {
        self.root = (root ?? Bundle.main.resourceURL?.appendingPathComponent("Site", isDirectory: true)
            ?? URL(fileURLWithPath: NSTemporaryDirectory())).standardizedFileURL
    }

    static func url(_ path: String) -> URL {
        URL(string: "\(scheme)://\(host)/\(path.hasPrefix("/") ? String(path.dropFirst()) : path)")!
    }

    /// Resolves a request path to a file inside `root`; refuses anything that would escape it.
    func file(for url: URL) -> URL? {
        var path = url.path
        if path.isEmpty || path == "/" { path = "/lux/home-royal.html" }
        let decoded = path.removingPercentEncoding ?? path
        let candidate = root.appendingPathComponent(String(decoded.drop(while: { $0 == "/" }))).standardizedFileURL
        let base = root.path.hasSuffix("/") ? root.path : root.path + "/"
        guard candidate.path.hasPrefix(base) else { return nil }
        var isDir: ObjCBool = false
        guard FileManager.default.fileExists(atPath: candidate.path, isDirectory: &isDir), !isDir.boolValue else { return nil }
        return candidate
    }

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url else { return task.didFailWithError(URLError(.badURL)) }
        guard let file = file(for: url), let data = try? Data(contentsOf: file, options: .mappedIfSafe) else {
            let body = Data("Not found".utf8)
            let r = HTTPURLResponse(url: url, statusCode: 404, httpVersion: "HTTP/1.1",
                                    headerFields: ["Content-Type": "text/plain; charset=utf-8", "Content-Length": "\(body.count)"])!
            task.didReceive(r); task.didReceive(body); task.didFinish(); return
        }
        var headers = ["Content-Type": Self.mime(for: file.pathExtension), "Cache-Control": "no-cache", "Accept-Ranges": "bytes"]
        // Audio and video ask for byte ranges.
        if let range = task.request.value(forHTTPHeaderField: "Range"), let (lo, hi) = Self.parseRange(range, size: data.count) {
            let slice = data.subdata(in: lo..<(hi + 1))
            headers["Content-Range"] = "bytes \(lo)-\(hi)/\(data.count)"
            headers["Content-Length"] = "\(slice.count)"
            task.didReceive(HTTPURLResponse(url: url, statusCode: 206, httpVersion: "HTTP/1.1", headerFields: headers)!)
            task.didReceive(slice)
        } else {
            headers["Content-Length"] = "\(data.count)"
            task.didReceive(HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: headers)!)
            task.didReceive(data)
        }
        task.didFinish()
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}

    static func parseRange(_ header: String, size: Int) -> (Int, Int)? {
        guard size > 0, header.hasPrefix("bytes=") else { return nil }
        let spec = header.dropFirst(6).split(separator: ",").first.map(String.init) ?? ""
        let parts = spec.split(separator: "-", omittingEmptySubsequences: false).map(String.init)
        guard parts.count == 2 else { return nil }
        if parts[0].isEmpty, let n = Int(parts[1]), n > 0 { return (max(0, size - n), size - 1) }
        guard let lo = Int(parts[0]), lo < size else { return nil }
        let hi = min(Int(parts[1]) ?? (size - 1), size - 1)
        return hi >= lo ? (lo, hi) : nil
    }

    static func mime(for ext: String) -> String {
        switch ext.lowercased() {
        case "html", "htm": return "text/html; charset=utf-8"
        case "js", "mjs": return "text/javascript; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "json": return "application/json"
        case "svg": return "image/svg+xml"
        case "png": return "image/png"
        case "jpg", "jpeg": return "image/jpeg"
        case "webp": return "image/webp"
        case "woff2": return "font/woff2"
        case "woff": return "font/woff"
        case "mp3": return "audio/mpeg"
        case "m4a": return "audio/mp4"
        case "wav": return "audio/wav"
        case "ogg": return "audio/ogg"
        case "mp4": return "video/mp4"
        case "webm": return "video/webm"
        case "txt": return "text/plain; charset=utf-8"
        default: return "application/octet-stream"
        }
    }
}
