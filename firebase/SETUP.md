# D App V12 – Firebase setup (not deployed)

1. Create a Firebase project and register a Web app.
2. Enable Authentication > Sign-in method > Anonymous.
3. Add the GitHub Pages host under authorized domains if needed.
4. Create Realtime Database in locked mode. Test `database.rules.json` in the Firebase Emulator Suite before deploying. Do not use public/test rules or enable location sharing until the rules have been verified for two users, an outsider, consent, expiry, and disconnect.
5. Put the Firebase web app config (including databaseURL) in `docs/firebase-config.js` as `window.D_FIREBASE_CONFIG = {...};`. Never add a service account or private key.
6. Test two devices with explicit consent, visible app only, cancellation and expiry. GPS is approximate. The session is limited to ten minutes. No background tracking or push backend is included. The database holds the current coordinate only while a session is active; cleanup on disconnect may be delayed by the network and needs testing. No history is intended.

The UI copies the invitation payload, not an image. A recipient pastes it within the installed app. No camera or photo permissions are requested.
