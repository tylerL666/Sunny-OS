import SwiftUI
import WebKit

@main
struct SunnyLinkApp: App {
    var body: some Scene { WindowGroup { LinkHome() } }
}

struct LinkHome: View {
    @AppStorage("sunnyAddress") private var address = ""
    @State private var endpoint: URL?
    @State private var problem = ""
    private var valid: Bool {
        let parts = address.split(separator: ".", omittingEmptySubsequences: false)
        let a = parts.compactMap { UInt8($0) }
        guard a.count == 4, a.map({ String($0) }).joined(separator: ".") == address else { return false }
        return a[0] == 10 || (a[0] == 192 && a[1] == 168) || (a[0] == 172 && (16...31).contains(a[1]))
    }
    var body: some View {
        VStack {
            if let url = endpoint {
                HStack {
                    Button("Change PC") { endpoint = nil; problem = "" }
                    Spacer()
                    Text("SUNNY LINK").font(.caption.monospaced())
                }.padding(.horizontal)
                LinkPage(url: url, problem: $problem)
            } else {
                Spacer()
                Text("SUNNY LINK").font(.largeTitle.bold())
                Text("Start Phone Link in SUNNY. Enter the private IP address shown on your computer. Use only on trusted Wi-Fi.").foregroundStyle(.secondary)
                TextField("192.168.1.24", text: $address).keyboardType(.decimalPad).textFieldStyle(.roundedBorder)
                Button("Connect") { endpoint = URL(string: "http://\(address):48665/") }
                    .buttonStyle(.borderedProminent).disabled(!valid)
                Spacer()
            }
            if !problem.isEmpty { Text(problem).foregroundStyle(.orange) }
        }.padding(12).preferredColorScheme(.dark)
    }
}

struct LinkPage: UIViewRepresentable {
    let url: URL
    @Binding var problem: String
    class Delegate: NSObject, WKNavigationDelegate {
        let owner: LinkPage
        init(_ owner: LinkPage) { self.owner = owner }
        func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            decisionHandler(navigationAction.request.url == owner.url ? .allow : .cancel)
        }
        func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
            owner.problem = error.localizedDescription
        }
    }
    func makeCoordinator() -> Delegate { Delegate(self) }
    func makeUIView(context: Context) -> WKWebView {
        let page = WKWebView()
        page.navigationDelegate = context.coordinator
        page.load(URLRequest(url: url))
        return page
    }
    func updateUIView(_ uiView: WKWebView, context: Context) {}
}
