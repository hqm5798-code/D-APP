import ActivityKit
import Foundation

struct DActivity: ActivityAttributes {
    struct ContentState: Codable, Hashable { var text: String }
}
