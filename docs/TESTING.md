# LocalLink test record

17–18 December 2026 · Android arm64 · Two physical phones and two Android emulators

## Automated

Run `npm run typecheck`, `npm run lint` and `npm test -- --runInBand`. 27 tests passed across three suites. TypeScript and ESLint passed. Jest covers IP and port validation, malformed signaling, candidate type, permission retry, call expiry, stale messages and room recovery. Mock-based media tests cover early ICE, audio focus loss, background transitions, cancellation during camera startup, capture shutdown ordering, a missing close event and delayed events during a new call. The session tests use mocks. Native media and discovery need integration tests on devices.

## Emulator observations

Pixel 7 (API 36) and Medium Phone (API 37), arm64, separate devices on AndroidWifi. The standalone APK was run without Metro and without ADB port forwarding. The virtual network had internet access. The app was configured without external signaling or ICE servers.

| Check | Observed result |
| --- | --- |
| Start and stop host, create a new room | New room ID displayed after restart |
| Android NSD | Matching room appeared on guest with either device hosting |
| Manual entry | Medium Phone joined Pixel 7 at its Wi-Fi IP and port 8989 |
| Permissions and rejection | In debug build, denied camera, received guidance, granted again and called. Host declined and guest saw Call declined |
| Accept, stream and switch camera | Both sides rendered remote and local synthetic video. Switching guest camera showed the virtual room on the host |
| Mic control | Mute indicator propagated to peer and cleared on unmute. Native recording configuration passed on both. Host system audio disabled for these AVDs. Actual speech not verified |
| Camera toggle | Peer showed camera-off state and live video returned |
| Home and return | Remote showed paused video and muted audio state. Video resumed on return |
| End and redial | Both roles could end calls. Android logs showed camera disposal, audio recording and playback stop, and peer disposal. Subsequent calls connected |
| Wi-Fi loss during a call | Guest retried. Host returned to waiting. Guest rejoined the same room after Wi-Fi restoration |

## Physical device observations

LocalLink 1.0 arm64 on shared Wi-Fi. Xiaomi M2101K7AI (Android 12) hosted and realme RMX3395 (Android 14) joined.

| Check | Evidence |
| --- | --- |
| Install and join | Both phones opened the home screen. NSD found the matching host ID and address. Both devices showed Connected with an established TCP socket on port 8989. |
| Decline and retry | The guest saw Call declined. Both retained their room connection. A second request was accepted. |
| Audio and video | The tester confirmed clear two-way sound and smooth video. Both cameras and microphones were active. WebRTC sampled about 30 fps from the Xiaomi and 24–25 fps from the realme during steady operation. |
| Mute state | The Xiaomi reflected realme mute and unmute. The realme showed the Xiaomi mute indicator. |
| Guest camera | Switched to the rear camera and back to the front. Hiding video closed the camera and the Xiaomi displayed “Their camera is off”. Showing video reopened the camera and remote rendering resumed. |
| Host camera | Xiaomi switched repeatedly between the front and rear cameras. Hide closed the camera for about eight seconds. Show reopened the rear camera and the realme rendered its stream at about 14–15 fps. The call remained connected. |
| Guest background and return | Sending the realme app to the background stopped its camera. The Xiaomi displayed the camera-off message. Returning restored video without a new call. Both timers passed four minutes. |
| Idle room recovery | The first call ended after about 6 minutes 51 seconds, before the planned Wi-Fi interruption. Android showed camera and microphone release on both devices. Xiaomi logged peer disposal, audio focus release and playback stop. After a separate seven-second Wi-Fi interruption, the realme rejoined the same room on a new TCP connection without manual input. |
| Mid-call Wi-Fi loss | On a second call, both devices rendered both streams before guest Wi-Fi was disabled for about eight seconds. The guest rejoined the same room over a new TCP connection about seven seconds after Wi-Fi was enabled. Both phones released camera and microphone. Restarting media requires a new call and acceptance. |
| Host hangup after redial | A third call connected after room recovery. When the host ended the call both screens showed “Call ended” and remained connected. Android reported no active camera or microphone afterwards. Both peers were disposed. The Xiaomi logged an AudioRecord thread timeout. The camera closed about 4.7 seconds after peer shutdown began. |

### Version 1.0.1 on physical phones, 18 December

The realme hosted and the Xiaomi joined as guest. The [APK hashes and device logs](device-checks.txt) show the same build on both phones. The recording captures the room connection, outgoing and incoming call, video, mute indicators, camera controls and guest hangup. Both devices returned to the same room after the call. Stopping the server on the realme closed port 8989 and the Xiaomi displayed a reconnect attempt.

The camera release change stops local capture before closing the peer. On this run the Xiaomi logged camera closure 107 ms after the WebRTC close request and peer disposal after 342 ms. The realme logged camera closure after 113 ms and peer disposal after 304 ms. Both stopped audio playback and recording. The earlier Xiaomi audio timeout did not recur on this call. These are single-run observations on individual device clocks.

### Recording guide

- **LocalLink-Demo.mp4** contains six labeled excerpts from physical screens. It omits idle time and dark rear-camera footage. The room opening and the connected screens are separate excerpts.
- **LocalLink-Full-Call.mp4** shows both screens together from the connected room through the end of the call. It includes the dark frames during camera switches. Both front cameras initially point toward the same ceiling from different positions.
- **LocalLink-Screenshots.zip** contains original phone screenshots and selected device logs. Recordings and full-size screenshots are distributed separately from the source code.
- Both MP4 files are silent. The two-way speech check was performed separately on version 1.0. Screen recording does not establish audio quality.

## Remaining coverage

Manual IP entry and permission denial followed by a new grant were observed on emulators. Repeat them on the physical phones, including separate microphone denial and a Settings grant. Physical audio interruptions, a long outage, mobile hotspot and Wi-Fi with internet disconnected remain unverified. The earlier mid-call Wi-Fi loss and background tests were performed on version 1.0.
