import SwiftUI
import UIKit
import CloudKit
import CoreLocation
import UserNotifications
import ActivityKit
import AVFoundation

@MainActor final class DModel: NSObject, ObservableObject, CLLocationManagerDelegate, UNUserNotificationCenterDelegate {
    @Published var pair: PairRef? = LocalVault.read("pair", as: PairRef.self)
    @Published var code: String = LocalVault.read("code", as: String.self) ?? String(format: "%06d", Int.random(in: 0...999999))
    @Published var lastPair: Date? = LocalVault.read("lastPair", as: Date.self)
    @Published var confirmed = false
    @Published var sharing = false
    @Published var distance: Double?
    @Published var uncertainty: Double = 0
    @Published var status = "Chạm thanh sóng để ghép đôi."
    @Published var busy = false
    @Published var demo = false
    @Published var demoDistance: Double = 500
    @Published var invitation: CKShare?
    let cloud = CloudPair()
    private let manager = CLLocationManager()
    private var local: CLLocation?
    private var loop: Task<Void, Never>?
    private var deadline = Date.distantPast
    private var rules = DistanceRules()
    private var player: AVAudioPlayer?
    private var live: Activity<DActivity>?
    private var generation = UUID()
    private var ticking = false
    private var liveExpiry: Task<Void, Never>?
    private var askedPermission = false
    private var lastTick = Date.distantPast
    var mayPair: Bool { lastPair.map { Date().timeIntervalSince($0) >= 30 * 86400 } ?? true }
    var shownDistance: Double? { demo ? demoDistance : distance }
    override init() {
        super.init()
        LocalVault.write("code", code)
        manager.delegate = self
        UNUserNotificationCenter.current().delegate = self
        manager.desiredAccuracy = kCLLocationAccuracyBest
        manager.distanceFilter = kCLDistanceFilterNone
        manager.pausesLocationUpdatesAutomatically = true
        manager.showsBackgroundLocationIndicator = true
    }
    func createInvite() async {
        guard !busy, pair == nil, mayPair else { return }
        busy = true; defer { busy = false }
        do {
            let (p, share) = try await cloud.create(code: code)
            pair = p; LocalVault.write("pair", p)
            invitation = share; status = "Gửi lời mời riêng qua iCloud và mã 6 số."
        } catch { status = error.localizedDescription }
    }
    func reopenInvite() async {
        guard let p = pair, p.host, !busy else { return }
        busy = true; defer { busy = false }
        do { invitation = try await cloud.share(p) } catch { status = error.localizedDescription }
    }
    func join(link: String, pin: String) async {
        guard !busy, pair == nil, mayPair, pin.count == 6, let url = URL(string: link.trimmingCharacters(in: .whitespacesAndNewlines)) else { return }
        busy = true; defer { busy = false }
        do {
            let p = try await cloud.accept(url: url, code: pin)
            pair = p; confirmed = true; LocalVault.write("pair", p); lockPair()
            status = "Đã ghép đôi. Chia sẻ chỉ bắt đầu khi bạn bật."
        } catch { status = error.localizedDescription }
    }
    func lockPair() {
        guard let p = pair, LocalVault.read("lockedZone", as: String.self) != p.zone else { return }
        let now = Date(); lastPair = now; LocalVault.write("lastPair", now); LocalVault.write("lockedZone", p.zone)
    }
    func refresh() async {
        guard let p = pair else { return }
        do {
            let r = try await cloud.root(p)
            guard (r["closed"] as? Int64 ?? 0) == 0 else { await stop(); confirmed = false; status = "Đối phương đã hủy ghép đôi."; return }
            let share = try await cloud.share(p)
            let accepted = share.participants.filter { $0.acceptanceStatus == .accepted }
            guard share.publicPermission == .none, share.participants.count == 2, accepted.count == 2 else {
                confirmed = false; if sharing { await stop() }; status = "Cần đúng hai người tham gia lời mời riêng."; return
            }
            confirmed = (r["joined"] as? Int64 ?? 0) == 1
            if confirmed { lockPair(); if !sharing { status = "Đã ghép đôi. Bật chia sẻ khi cả hai muốn sử dụng." } }
        } catch { if sharing { await stop() }; confirmed = false; status = error.localizedDescription }
    }
    func opened() async {
        // Request permission on first launch, without starting GPS or sharing.
        if !askedPermission && manager.authorizationStatus == .notDetermined {
            askedPermission = true
            manager.requestAlwaysAuthorization()
        }
        if sharing {
            if deadline <= Date() { await stop(); return }
            distance = nil
            local = nil
            lastTick = .distantPast
            manager.startUpdatingLocation()
            // Wait for a fresh location callback, then refresh CloudKit.
        } else { await refresh() }
    }
    func start() async {
        guard !sharing, !demo, !busy else { return }
        await refresh()
        guard confirmed, pair != nil else { return }
        let auth = manager.authorizationStatus
        if auth == .notDetermined { manager.requestAlwaysAuthorization(); status = "Cho phép vị trí rồi chạm Bật chia sẻ lần nữa."; return }
        if auth == .authorizedWhenInUse { manager.requestAlwaysAuthorization() }
        guard auth == .authorizedWhenInUse || auth == .authorizedAlways else { status = "Chưa được cấp quyền vị trí."; return }
        _ = try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound])
        deadline = Date().addingTimeInterval(30 * 60)
        generation = UUID(); rules = DistanceRules(); distance = nil; local = nil; lastTick = .distantPast
        manager.allowsBackgroundLocationUpdates = true
        sharing = true; status = "Đang chia sẻ tối đa 30 phút, kể cả khi khóa máy."
        manager.startUpdatingLocation()
        loop = Task { [weak self] in
            while !Task.isCancelled {
                guard let self else { break }
                await self.tick()
                try? await Task.sleep(nanoseconds: 12_000_000_000)
            }
        }
    }
    func movedToBackground() async { if sharing && deadline <= Date() { await stop() } }
    func stop() async {
        generation = UUID(); loop?.cancel(); loop = nil
        manager.stopUpdatingLocation(); manager.allowsBackgroundLocationUpdates = false
        sharing = false; local = nil; distance = nil; status = "Đã ngừng chia sẻ."
        if let p = pair { do { try await cloud.removeSample(p) } catch { status = "Đã dừng trên máy; dữ liệu cũ hết hiệu lực sau 35 giây." } }
        liveExpiry?.cancel(); liveExpiry = nil
        if let live { await live.end(nil, dismissalPolicy: .immediate); self.live = nil }
        UNUserNotificationCenter.current().removeDeliveredNotifications(withIdentifiers: DistanceRules.Event.allCases.map { "D-\($0.rawValue)" })
        UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: DistanceRules.Event.allCases.map { "D-\($0.rawValue)" })
    }
    func unpair() async {
        guard !busy else { return }; busy = true; defer { busy = false }
        await stop()
        guard let p = pair else { return }
        do { try await cloud.close(p); pair = nil; confirmed = false; LocalVault.clear("pair"); status = "Đã hủy ghép đôi." }
        catch let e as CKError where [.unknownItem, .zoneNotFound, .permissionFailure].contains(e.code) {
            pair = nil; confirmed = false; LocalVault.clear("pair"); status = "Đã hủy kết nối trên máy này."
        } catch { status = "Đã dừng chia sẻ. Chưa hủy được trên iCloud: \(error.localizedDescription)" }
    }
    func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        if sharing, let l = locations.last, l.horizontalAccuracy >= 0, l.horizontalAccuracy <= 100, abs(l.timestamp.timeIntervalSinceNow) < 20 {
            local = l
            // First fresh sample / foreground refresh need not wait for the periodic loop.
            if distance == nil { Task { await tick() } }
        }
    }
    func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) { distance = nil; status = "Không lấy được vị trí." }
    func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        if sharing && manager.authorizationStatus != .authorizedWhenInUse && manager.authorizationStatus != .authorizedAlways { Task { await stop() } }
    }
    private func tick() async {
        guard sharing, !ticking, let p = pair else { return }
        ticking = true; defer { ticking = false }
        if deadline <= Date() { await stop(); return }
        guard Date().timeIntervalSince(lastTick) >= 8 else { return }
        guard let local, abs(local.timestamp.timeIntervalSinceNow) < 25 else { distance = nil; return }
        lastTick = Date()
        let token = generation
        do {
            let root = try await cloud.root(p)
            let share = try await cloud.share(p)
            guard sharing, token == generation else { return }
            guard (root["closed"] as? Int64 ?? 0) == 0, (root["joined"] as? Int64 ?? 0) == 1,
                  share.publicPermission == .none, share.participants.count == 2,
                  share.participants.filter({ $0.acceptanceStatus == .accepted }).count == 2 else { await stop(); return }
            guard abs(local.timestamp.timeIntervalSinceNow) < 25 else { distance = nil; return }
            try await cloud.publish(p, location: local, until: deadline)
            guard sharing, token == generation else { try? await cloud.removeSample(p); return }
            let remote = try await cloud.remote(p)
            guard sharing, token == generation else { return }
            guard let remote else { distance = nil; status = "Chờ dữ liệu mới từ cả hai máy."; return }
            let d = local.distance(from: remote)
            uncertainty = local.horizontalAccuracy + remote.horizontalAccuracy
            distance = d; status = "Khoảng cách GPS ước lượng."
            if let event = rules.update(distance: d, uncertainty: uncertainty) { await emit(event) }
        } catch { distance = nil; status = "Đang chờ kết nối iCloud." }
    }
    func setDemo(_ enabled: Bool) async {
        if enabled && sharing { await stop() }
        if enabled { _ = try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) }
        if !enabled { await stop() }
        demo = enabled; generation = UUID(); rules = DistanceRules()
    }
    func test(_ d: Double) async {
        guard demo else { return }; demoDistance = d
        if let e = rules.update(distance: d, uncertainty: 0) { await emit(e) }
    }
    nonisolated func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification) async -> UNNotificationPresentationOptions {
        [.banner, .list, .sound]
    }
    private func emit(_ event: DistanceRules.Event) async {
        let foreground = UIApplication.shared.applicationState == .active
        let text = DistanceRules.label(Double(event.rawValue))
        let token = generation
        // Live Activities can be started locally only in foreground. Otherwise use a normal notification.
        var displayedLive = false
        if ActivityAuthorizationInfo().areActivitiesEnabled {
            let content = ActivityContent(state: DActivity.ContentState(text: text), staleDate: Date().addingTimeInterval(12))
            if let activity = live, activity.activityState == .active {
                await activity.update(content); displayedLive = true
            } else if foreground {
                live = try? Activity.request(attributes: DActivity(), content: content, pushType: nil)
                displayedLive = live != nil
            }
            if displayedLive, let activity = live {
                liveExpiry?.cancel()
                liveExpiry = Task { [weak self] in
                    do { try await Task.sleep(nanoseconds: 10_000_000_000) } catch { return }
                    await activity.end(nil, dismissalPolicy: .immediate)
                    if self?.live?.id == activity.id { self?.live = nil }
                }
            }
        }
        guard token == generation, sharing || demo else { return }
        if !displayedLive || (!foreground && event == .chime) {
            let c = UNMutableNotificationContent(); c.title = "♥  \(text)"; c.body = ""
            // No public API for custom background vibration patterns.
            c.sound = !foreground && event == .chime ? UNNotificationSound(named: UNNotificationSoundName(rawValue: "ting.wav")) : nil
            let center = UNUserNotificationCenter.current()
            center.removeDeliveredNotifications(withIdentifiers: DistanceRules.Event.allCases.map { "D-\($0.rawValue)" })
            try? await center.add(.init(identifier: "D-\(event.rawValue)", content: c, trigger: nil))
        }
        guard foreground, token == generation else { return }
        switch event {
        case .farNotice, .notice: break
        case .pulse, .doublePulse:
            let impact = UIImpactFeedbackGenerator(style: .light); impact.prepare(); impact.impactOccurred()
            if event == .doublePulse { try? await Task.sleep(nanoseconds: 250_000_000); if token == generation && UIApplication.shared.applicationState == .active { impact.impactOccurred() } }
        case .chime:
            guard let url = Bundle.main.url(forResource: "ting", withExtension: "wav") else { return }
            try? AVAudioSession.sharedInstance().setCategory(.ambient, mode: .default)
            player = try? AVAudioPlayer(contentsOf: url); player?.play()
        }
    }
}
