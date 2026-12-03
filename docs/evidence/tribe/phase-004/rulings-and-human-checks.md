# Tribe 4 · Owner rulings and outstanding human checks

## Rulings (root, after Tribe 4 acceptance)
1. **`mobile/eslint.config.js`:** approved where it is. It holds the hex-colour lint ban (REQ-5).
2. **Tab bar on iOS 26:** the JS `Tabs` bar with the custom shell bar is used on every platform, including iOS 26, so there is no NativeTabs Liquid Glass bar.
   - **Reason:** Create must stay an **action** that opens a sheet over the current tab (REQ-11, REQ-12). NativeTabs can only hold route tabs, and it cannot host an action item without navigating.
   - **Revisit:** when NativeTabs supports action items.
3. **Real-device checks:** these are a human step for the owner, to be done later. They cannot be observed in the web preview.

## Human checks still open (owner, on real devices; record the device and OS)
| Check | Where | Expected |
|---|---|---|
| iOS edge-swipe back on Search, Inbox and Profile | iPhone, Expo Go | swipe returns to the tab it was opened from |
| Android hardware or gesture Back | Android, Expo Go | Back closes the Create sheet, and on a stacked screen returns to the tab |
| Dynamic Type / font scale at 130 % | iOS Larger Text; Android font size | tab labels, titles and empty states are not clipped |
| Reduced motion | iOS Reduce Motion; Android Remove animations | the Create sheet appears without sliding |
| Drag-to-dismiss feel (P7) | both platforms | finger-tracked drag; dismisses past min(64 px, 15 % of the sheet height) or on a downward flick; otherwise springs back |
| Safe areas | notch and home-indicator devices | no content under the status bar or home indicator |
| Haptics | not used in the shell yet | n/a |
