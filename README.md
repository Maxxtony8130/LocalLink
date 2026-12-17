# LocalLink

One-to-one Android video calls over local Wi-Fi. Either phone can host a room. The phones discover each other with Android NSD, exchange signaling over a local WebSocket and send audio and video directly through WebRTC. The standalone APK runs without Metro, a cloud account or an external signaling server.

**[Download APK](https://github.com/Maxxtony8130/LocalLink/releases/download/v1.0.1/LocalLink.apk)** · [Demo video · 47s](https://github.com/Maxxtony8130/LocalLink/releases/download/v1.0.1/LocalLink-Demo.mp4) · [Full call · 1m 56s](https://github.com/Maxxtony8130/LocalLink/releases/download/v1.0.1/LocalLink-Full-Call.mp4) · [Screenshots and logs](https://github.com/Maxxtony8130/LocalLink/releases/download/v1.0.1/LocalLink-Screenshots.zip) · [Checksums](https://github.com/Maxxtony8130/LocalLink/releases/download/v1.0.1/SHA256SUMS.txt)

[Version 1.0.1](https://github.com/Maxxtony8130/LocalLink/releases/tag/v1.0.1) is a test build for **arm64-v8a, Android 7.0 or later**. Use a trusted private network. Room IDs are visible on the LAN and signaling is unencrypted and unauthenticated.

<p>
  <img src="docs/screenshots/home.png" width="23%" alt="Choose Host or Join">
  <img src="docs/screenshots/room.png" width="23%" alt="Host room with its ID and address">
  <img src="docs/screenshots/incoming.png" width="23%" alt="Incoming video call on the host">
  <img src="docs/screenshots/live-call.png" width="23%" alt="Live call with remote video and local preview">
</p>

The recordings show a realme RMX3395 (Android 14) hosting a Xiaomi M2101K7AI (Android 12). Both videos are silent. Two-way speech was checked separately on version 1.0. The [test record](docs/TESTING.md) distinguishes the two builds and links to [device logs](docs/device-checks.txt).

## Try a call

1. Install the same testing APK on both Android phones. Connect both to a private Wi-Fi network that allows devices to reach one another, or try a hotspot that permits peer traffic.
2. On phone A choose **Host a room**. Keep that screen open.
3. On phone B choose **Join a room**. Select the 8-character room ID shown on A. If discovery is blocked, enter A's Wi-Fi IPv4 address and port 8989. If multiple addresses appear, use the one on B's subnet.
4. On B tap **Start video call** and allow camera and microphone access. On A accept the call and grant the same permissions. Keep phones in different rooms or use headphones to avoid feedback.
5. Use **Mute**, **Hide**, **Flip** and **End**. Ending a call leaves both devices connected for redial. **Leave room** disconnects the guest. **Stop hosting** closes the server and removes its advertisement.

## Build locally

Use Node 22.11+ and npm, JDK 17, Android SDK 36 with build-tools 36.0.0, NDK 27.1.12297006, CMake 3.22.1 and Android platform tools. Set ANDROID_HOME and put platform-tools on PATH. First builds require internet for packages. The Gradle wrapper is included.

```sh
git clone https://github.com/Maxxtony8130/LocalLink.git
cd LocalLink
npm ci
npm run typecheck
npm run lint
npm test -- --runInBand
cd android
./gradlew :app:assembleRelease -PreactNativeArchitectures=arm64-v8a
adb devices
adb -s DEVICE_SERIAL install -r app/build/outputs/apk/release/app-release.apk
```

Repeat install for the second serial. Omit the architecture flag to build all configured ABIs. Standalone testing builds use Android debug signing. The published APK was signed with the React Native template debug key. Local builds use your Android debug keystore. If signatures differ, uninstall the test copy before installing your build. Use a private release key for production.

For development start Metro with `npm start` and run `npm run android` with one device connected. With multiple USB devices, build `:app:assembleDebug`, install the debug APK on each serial and run `adb -s DEVICE_SERIAL reverse tcp:8081 tcp:8081` for each. Metro serves development JS only.

## How it works

- [Architecture diagram and lifecycle](docs/ARCHITECTURE.md) covers the TypeScript session, Kotlin bridge, audio focus, camera ownership and cleanup.
- [Signaling sequence](docs/SIGNALING.md) follows room discovery, approval, SDP, ICE, hangup and reconnection.
- [Device tests and remaining coverage](docs/TESTING.md) describes automated checks and observations from the phones and emulators. See also [the connected guest screen](docs/screenshots/guest.png).

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| No rooms appear | Verify the host is still running. Try its private IPv4 address and port 8989 if multicast is filtered. |
| The room connects but media times out | Check camera and microphone permissions and confirm the network allows direct device traffic. There is no STUN or TURN fallback. |
| Wi-Fi drops | After the guest rejoins, start and accept a new call. If the host address or room ID changed, discover it again. |
| Audio echoes | Separate the phones or use headphones. Keep the app in the foreground during a call. |

## Dependencies

| Component | Purpose |
| --- | --- |
| React 19.2.3 / React Native 0.85.3 / TypeScript | Android interface and session logic |
| react-native-webrtc 155.0.2 / org.jitsi:webrtc 155.0.1 | Native media capture, rendering and peer connection |
| Java-WebSocket 1.6.0 | Kotlin-managed client and embedded signaling server |
| Android NSD, AudioManager, Kotlin | LAN discovery and audio lifecycle |
| react-native-safe-area-context, react-native-svg, lucide-react-native | Insets, original illustration and control icons |
| React Native CLI, Metro, Babel, Gradle, Jest, ESLint, Prettier | Build, testing and formatting |

See [package.json](package.json), [package-lock.json](package-lock.json) and [Android build settings](android/app/build.gradle) for dependency details.
