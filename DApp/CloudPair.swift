import Foundation
import CloudKit
import CoreLocation
import Security

struct PairRef: Codable {
    var record: String
    var zone: String
    var owner: String
    var host: Bool
    var code: String
    var id: CKRecord.ID { CKRecord.ID(recordName: record, zoneID: .init(zoneName: zone, ownerName: owner)) }
}

// Local cooldown survives normal restarts and many reinstalls; not a server-enforced limit.
enum LocalVault {
    static let service = Bundle.main.bundleIdentifier ?? "D.local"
    static func read<T: Decodable>(_ key: String, as type: T.Type) -> T? {
        let q: [String: Any] = [kSecClass as String:kSecClassGenericPassword, kSecAttrService as String:service, kSecAttrAccount as String:key, kSecReturnData as String:true, kSecMatchLimit as String:kSecMatchLimitOne]
        var result: CFTypeRef?
        guard SecItemCopyMatching(q as CFDictionary, &result) == errSecSuccess, let data = result as? Data else { return nil }
        return try? JSONDecoder().decode(type, from: data)
    }
    static func write<T: Encodable>(_ key: String, _ value: T) {
        guard let data = try? JSONEncoder().encode(value) else { return }
        let q: [String: Any] = [kSecClass as String:kSecClassGenericPassword, kSecAttrService as String:service, kSecAttrAccount as String:key]
        let attrs: [String: Any] = [kSecValueData as String:data, kSecAttrAccessible as String:kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly]
        if SecItemUpdate(q as CFDictionary, attrs as CFDictionary) == errSecItemNotFound {
            SecItemAdd(q.merging(attrs) { _, new in new } as CFDictionary, nil)
        }
    }
    static func clear(_ key: String) {
        SecItemDelete([kSecClass as String:kSecClassGenericPassword,kSecAttrService as String:service,kSecAttrAccount as String:key] as CFDictionary)
    }
}

struct PairFailure: LocalizedError { var errorDescription: String?; init(_ message: String) { errorDescription = message } }

final class CloudPair {
    let container = CKContainer.default()
    func db(_ p: PairRef) -> CKDatabase { p.host ? container.privateCloudDatabase : container.sharedCloudDatabase }
    func create(code: String) async throws -> (PairRef, CKShare) {
        guard try await container.accountStatus() == .available else { throw PairFailure("Cần đăng nhập iCloud.") }
        let zone = CKRecordZone(zoneName: "D-" + UUID().uuidString)
        _ = try await container.privateCloudDatabase.save(zone)
        let root = CKRecord(recordType: "DPair", recordID: CKRecord.ID(recordName: "pair", zoneID: zone.zoneID))
        root["code"] = code as CKRecordValue
        root["joined"] = 0 as CKRecordValue
        root["closed"] = 0 as CKRecordValue
        let share = CKShare(rootRecord: root)
        share[CKShare.SystemFieldKey.title] = "D" as CKRecordValue
        share.publicPermission = .none // Never make a public location share.
        let (saved, _) = try await container.privateCloudDatabase.modifyRecords(saving: [root, share], deleting: [], savePolicy: .ifServerRecordUnchanged, atomically: true)
        _ = try saved[root.recordID]?.get()
        guard let actual = try saved[share.recordID]?.get() as? CKShare else { throw PairFailure("Không tạo được lời mời iCloud.") }
        return (PairRef(record: root.recordID.recordName, zone: zone.zoneID.zoneName, owner: zone.zoneID.ownerName, host: true, code: code), actual)
    }
    func accept(url: URL, code: String) async throws -> PairRef {
        guard url.scheme == "https", url.host == "www.icloud.com" || url.host == "icloud.com" else { throw PairFailure("Chỉ nhận liên kết chia sẻ iCloud chính thức.") }
        let metadata = try await container.fetchShareMetadata(with: url)
        return try await accept(metadata: metadata, code: code)
    }
    func accept(metadata: CKShare.Metadata, code: String) async throws -> PairRef {
        guard metadata.containerIdentifier == container.containerIdentifier else { throw PairFailure("Lời mời không thuộc ứng dụng D.") }
        if metadata.participantStatus != .accepted { _ = try await container.accept(metadata) }
        guard let rootID = metadata.hierarchicalRootRecordID else { throw PairFailure("Lời mời không hợp lệ.") }
        let p = PairRef(record: rootID.recordName, zone: rootID.zoneID.zoneName, owner: rootID.zoneID.ownerName, host: false, code: code)
        let r = try await db(p).record(for: p.id)
        guard r["code"] as? String == code, (r["closed"] as? Int64 ?? 0) == 0 else { throw PairFailure("Mã không đúng hoặc lời mời đã đóng.") }
        guard (r["joined"] as? Int64 ?? 0) == 0 else { throw PairFailure("Lời mời đã được sử dụng.") }
        r["joined"] = 1 as CKRecordValue
        _ = try await db(p).save(r)
        return p
    }
    func share(_ p: PairRef) async throws -> CKShare {
        let r = try await db(p).record(for: p.id)
        guard let ref = r.share, let share = try await db(p).record(for: ref.recordID) as? CKShare else { throw PairFailure("Không tìm thấy lời mời.") }
        return share
    }
    func root(_ p: PairRef) async throws -> CKRecord { try await db(p).record(for: p.id) }
    func sampleID(_ p: PairRef, host: Bool) -> CKRecord.ID { .init(recordName: host ? "host-sample" : "guest-sample", zoneID: p.id.zoneID) }
    func publish(_ p: PairRef, location: CLLocation, until: Date) async throws {
        let id = sampleID(p, host: p.host)
        let r: CKRecord
        do { r = try await db(p).record(for: id) }
        catch let e as CKError where e.code == .unknownItem {
            r = CKRecord(recordType: "DSample", recordID: id)
            r.parent = CKRecord.Reference(recordID: p.id, action: .none)
        }
        r["point"] = location as CKRecordValue
        r["accuracy"] = location.horizontalAccuracy as CKRecordValue
        r["stamp"] = location.timestamp as CKRecordValue
        r["until"] = until as CKRecordValue
        _ = try await db(p).save(r)
    }
    func remote(_ p: PairRef) async throws -> CLLocation? {
        let r: CKRecord
        do { r = try await db(p).record(for: sampleID(p, host: !p.host)) }
        catch let e as CKError where e.code == .unknownItem { return nil }
        guard let point = r["point"] as? CLLocation, let a = r["accuracy"] as? Double, let stamp = r["stamp"] as? Date, let until = r["until"] as? Date,
              a >= 0, a <= 100, abs(stamp.timeIntervalSinceNow) < 35, until > Date() else { return nil }
        return CLLocation(coordinate: point.coordinate, altitude: 0, horizontalAccuracy: a, verticalAccuracy: -1, timestamp: stamp)
    }
    func removeSample(_ p: PairRef) async throws {
        do { _ = try await db(p).deleteRecord(withID: sampleID(p, host: p.host)) }
        catch let e as CKError where e.code == .unknownItem { }
    }
    func close(_ p: PairRef) async throws {
        if p.host { _ = try await db(p).deleteRecordZone(withID: p.id.zoneID) }
        else {
            try await removeSample(p)
            let r = try await root(p)
            r["closed"] = 1 as CKRecordValue
            _ = try await db(p).save(r)
        }
    }
}
