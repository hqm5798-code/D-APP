import SwiftUI
import UIKit
import CloudKit
import UserNotifications

#if PERSONAL_DEMO
@main struct PersonalDemoApp: App {
    var body: some Scene {
        WindowGroup { PersonalDemoView() }
    }
}

private struct PersonalDemoView: View {
    @State private var distance = 500.0
    @State private var controls = false
    private let samples = [150000, 12580, 1200, 1000, 500, 200, 50, 20, 1]

    var body: some View {
        Button { controls = true } label: {
            WaveCard(distance: distance, demo: true)
        }
        .buttonStyle(.plain)
        .padding(.horizontal, 24)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Color.white)
        .preferredColorScheme(.light)
        .accessibilityHint("Chọn khoảng cách mô phỏng")
        .sheet(isPresented: $controls) {
            NavigationStack {
                Form {
                    Section("Khoảng cách mô phỏng") {
                        ForEach(samples, id: \.self) { sample in
                            Button(DistanceRules.label(Double(sample))) {
                                distance = Double(sample)
                                controls = false
                            }
                        }
                    }
                    Text("Bản thử cá nhân dùng dữ liệu mô phỏng.").font(.footnote)
                }
                .navigationTitle("Thử D App")
                .toolbar { Button("Xong") { controls = false } }
            }
        }
    }
}
#else
@main struct DApp: App {
    @StateObject private var model = DModel()
    @Environment(\.scenePhase) private var phase
    var body: some Scene {
        WindowGroup {
            Home(model: model)
                .task { await model.opened() }
                .onChange(of: phase) { _, new in
                    Task { if new == .background { await model.movedToBackground() } else if new == .active { await model.refresh() } }
                }
        }
    }
}

#endif

let rose = Color(red: 214/255, green: 165/255, blue: 168/255)
struct WaveCard: View {
    var distance: Double?
    var uncertainty: Double = 0
    var demo: Bool = false
    private let bars: [CGFloat] = [12,18,24,16,32,42,28,53,36,24,43,60,35,22,45,65,48,28,42,57,35,20,42,60,38,25,34,18,28,15,22,12]
    private var progress: Double { distance.map(DistanceRules.progress) ?? 0 }

    private func bar(at index: Int, step: CGFloat) -> some View {
        let level = progress * Double(bars.count) - Double(index)
        let opacity: Double = 0.15 + 0.85 * max(0, min(1, level))
        return Capsule()
            .fill(Color.white.opacity(opacity))
            .frame(width: step * 0.58, height: bars[index] * 0.92)
    }

    private func wave(width: CGFloat) -> some View {
        let step = width / CGFloat(bars.count + 5)
        let meet = distance.map { $0 + uncertainty <= 1 } ?? false
        return HStack(spacing: step * 0.42) {
            ForEach(bars.indices, id: \.self) { index in
                bar(at: index, step: step)
            }
            Image(systemName: "heart.fill")
                .font(.system(size: step * 3.5))
                .foregroundStyle(Color.white.opacity(meet ? 1 : 0.15))
                .padding(.leading, step * 0.35)
        }.frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    var body: some View {
        VStack(spacing: 12) {
            GeometryReader { geo in
                wave(width: geo.size.width)
            }.frame(height: 70)
            Text(distance.map { DistanceRules.label($0) } ?? "— m")
                .font(.system(size: 11, weight: .regular)).monospacedDigit().foregroundStyle(.white)
        }
        .padding(.horizontal, 17).padding(.vertical, 23)
        .background(rose, in: RoundedRectangle(cornerRadius: 28))
        .animation(.easeInOut(duration: 0.65), value: progress)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(distance.map { "Khoảng cách ước lượng \(DistanceRules.label($0))" } ?? "Chưa có khoảng cách")
    }
}
struct Home: View {
    @ObservedObject var model: DModel
    @State private var panel = false
    var body: some View {
        ZStack {
            Color.white.ignoresSafeArea()
            Button { panel = true } label: {
                WaveCard(distance: model.shownDistance, uncertainty: model.demo ? 0 : model.uncertainty, demo: model.demo)
            }.buttonStyle(.plain).padding(.horizontal, 24)
                .accessibilityHint("Mở ghép đôi và quyền chia sẻ")
            // Status is only displayed while sharing, so consent is always visible.
            VStack { Spacer(); if model.sharing { Button("Dừng chia sẻ") { Task { await model.stop() } }.font(.caption).foregroundStyle(.secondary).padding(.bottom, 16) } }
        }
        .sheet(isPresented: $panel) { PairPanel(model: model) }
        .preferredColorScheme(.light)
    }
}
struct PairPanel: View {
    @ObservedObject var model: DModel
    @Environment(\.dismiss) private var dismiss
    @State private var pin = ""
    @State private var link = ""
    @State private var consent = false
    @State private var unpairAlert = false
    var body: some View {
        NavigationStack {
            Form {
                Section {
                    Text(model.status).font(.footnote)
                    if model.demo { Text("Chế độ thử, không dùng GPS hoặc iCloud.").font(.footnote) }
                }
                if model.pair == nil {
                    Section("Ghép đôi") {
                        Text(model.code).font(.system(size: 30, weight: .regular, design: .monospaced)).textSelection(.enabled)
                        if model.mayPair {
                            Button("Tạo lời mời iCloud riêng") { Task { await model.createInvite() } }.disabled(model.busy || model.demo)
                            TextField("Liên kết iCloud từ người kia", text: $link).textInputAutocapitalization(.never).autocorrectionDisabled()
                            TextField("Mã 6 chữ số của người kia", text: $pin).keyboardType(.numberPad)
                                .onChange(of: pin) { _, value in pin = String(value.filter(\.isNumber).prefix(6)) }
                            Button("Xác nhận ghép đôi") { Task { await model.join(link: link, pin: pin) } }.disabled(pin.count != 6 || link.isEmpty || model.busy || model.demo)
                        } else { Text("Chưa hết 30 ngày kể từ lần ghép đôi gần nhất.") }
                    }
                } else {
                    Section("Kết nối") {
                        if model.pair?.host == true && !model.confirmed {
                            Text("Mã: \(model.code)").monospacedDigit().textSelection(.enabled)
                            Button("Mở lời mời riêng") { Task { await model.reopenInvite() } }.disabled(model.busy)
                        }
                        Button("Kiểm tra kết nối") { Task { await model.refresh() } }
                        if model.confirmed && !model.sharing {
                            Toggle("Tôi đồng ý chia sẻ vị trí hiện tại với người đã ghép đôi", isOn: $consent)
                            Text("Phiên tối đa 30 phút, tiếp tục khi dùng app khác hoặc khóa máy nếu iOS cho phép. Hai thiết bị có quyền dừng bất cứ lúc nào. Vị trí mới nhất được lưu trong vùng iCloud riêng tư đã chia sẻ; không lưu tuyến đường. Khi chạy nền iOS hiển thị chỉ báo vị trí.").font(.caption)
                            Button("Bật chia sẻ") { Task { await model.start(); if model.sharing { dismiss() } } }.disabled(!consent || model.demo)
                        }
                        if model.sharing { Button("Dừng chia sẻ", role: .destructive) { Task { await model.stop() } } }
                        Button("Hủy ghép đôi", role: .destructive) { unpairAlert = true }
                    }
                }
                Section("Thử giao diện") {
                    Toggle("Mô phỏng", isOn: Binding(get: { model.demo }, set: { v in Task { await model.setDemo(v) } }))
                    if model.demo {
                        Slider(value: Binding(get: { model.demoDistance }, set: { model.demoDistance = $0 }), in: 0...1200, step: 1)
                        Text(DistanceRules.label(model.demoDistance)).monospacedDigit()
                        ForEach([150000,12580,1200,1000,500,200,50,20,1], id: \.self) { n in
                            Button(DistanceRules.label(Double(n))) { Task { await model.test(Double(n)) } }
                        }
                    }
                }
            }.navigationTitle("Ghép đôi").navigationBarTitleDisplayMode(.inline)
                .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Xong") { dismiss() } } }
                .alert("Hủy ghép đôi?", isPresented: $unpairAlert) {
                    Button("Hủy ghép đôi", role: .destructive) { Task { await model.unpair() } }; Button("Quay lại", role: .cancel) {}
                } message: { Text("Bạn có thể dừng ngay. Thời hạn ghép đôi 30 ngày vẫn được giữ.") }
                .sheet(isPresented: Binding(get: { model.invitation != nil }, set: { if !$0 { model.invitation = nil } })) {
                    if let share = model.invitation { CloudShareView(share: share, container: model.cloud.container) }
                }
        }
    }
}
struct CloudShareView: UIViewControllerRepresentable {
    let share: CKShare; let container: CKContainer
    func makeUIViewController(context: Context) -> UICloudSharingController {
        let c = UICloudSharingController(share: share, container: container)
        c.availablePermissions = [.allowPrivate, .allowReadWrite]
        c.delegate = context.coordinator
        return c
    }
    func updateUIViewController(_ uiViewController: UICloudSharingController, context: Context) {}
    func makeCoordinator() -> Coordinator { Coordinator() }
    final class Coordinator: NSObject, UICloudSharingControllerDelegate {
        func itemTitle(for csc: UICloudSharingController) -> String? { "D" }
        func cloudSharingController(_ csc: UICloudSharingController, failedToSaveShareWithError error: Error) {}
    }
}
