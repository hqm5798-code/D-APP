import Foundation

// Pure Swift: also used by the Linux/macOS command-line tests.
struct DistanceRules {
    enum Event: Int, CaseIterable { case farNotice = 1000, notice = 500, pulse = 200, doublePulse = 50, chime = 20 }
    private var fired = Set<Event>()
    mutating func update(distance: Double, uncertainty: Double) -> Event? {
        guard distance.isFinite, uncertainty.isFinite, distance >= 0, uncertainty >= 0 else { return nil }
        // Reset only after moving well outside the approach area.
        if distance - uncertainty > 1200 { fired.removeAll() }
        let eligible = Event.allCases.filter { distance + uncertainty <= Double($0.rawValue) && !fired.contains($0) }
        // On a sudden jump, emit only the closest event, not a burst of old alerts.
        guard let event = eligible.last else { return nil }
        for e in Event.allCases where e.rawValue >= event.rawValue { fired.insert(e) }
        return event
    }
    static func progress(_ distance: Double) -> Double {
        guard distance.isFinite else { return 0 }
        if distance <= 1 { return 1 }
        if distance >= 1000 { return 0 }
        return 1 - log(distance) / log(1000)
    }
    static func label(_ d: Double) -> String {
        guard d.isFinite, d >= 0 else { return "— m" }
        return String(format: "%.0f m", d)
    }
}
