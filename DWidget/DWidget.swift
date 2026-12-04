import SwiftUI
import WidgetKit
import ActivityKit

@main struct DWidget: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: DActivity.self) { context in
            HStack(spacing: 9) {
                Image(systemName: "heart.fill").font(.system(size: 18))
                Text(context.state.text).font(.system(size: 16))
                Spacer(minLength: 0)
            }.foregroundStyle(.white).padding(16)
                .activityBackgroundTint(Color(red: 214/255, green: 165/255, blue: 168/255))
                .activitySystemActionForegroundColor(.white)
        } dynamicIsland: { context in
            DynamicIsland {
                DynamicIslandExpandedRegion(.center) {
                    HStack(spacing: 8) { Image(systemName: "heart.fill"); Text(context.state.text) }.foregroundStyle(.white)
                }
            } compactLeading: { Image(systemName: "heart.fill").foregroundStyle(.white) }
            compactTrailing: { Text(context.state.text).font(.caption).foregroundStyle(.white) }
            minimal: { Image(systemName: "heart.fill").foregroundStyle(.white) }
            .keylineTint(Color(red: 214/255, green: 165/255, blue: 168/255))
        }
    }
}
