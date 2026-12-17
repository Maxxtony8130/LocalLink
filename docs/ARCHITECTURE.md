# LocalLink architecture

[Quick start](../README.md) · [Signaling sequence](SIGNALING.md) · [Test record](TESTING.md)

Each phone runs the same APK. The host runs a signaling server for the lifetime of the room. A call creates a separate peer connection for media. Ending a call keeps the room available for redial.

```mermaid
flowchart TB
  subgraph A[Phone A - Host]
    AUI[React Native UI] --- AS[TypeScript Session]
    AS --- AK[Kotlin bridge and Android services]
    AS --- AM[MediaCall + native WebRTC]
  end
  subgraph B[Phone B - Guest]
    BUI[React Native UI] --- BS[TypeScript Session]
    BS --- BK[Kotlin bridge and Android services]
    BS --- BM[MediaCall + native WebRTC]
  end
  AK <-->|NSD discovery and WebSocket signaling| BK
  AM <-->|Direct WebRTC audio and video| BM
```

- **App.tsx** uses a single session snapshot for navigation, including Android Back. A finite set of room and call states keeps the visible screen consistent with the socket. No additional router or global state library is needed.
- **src/Session.ts** owns signaling, call identity, timers, permissions, reconnection and lifecycle transitions. **src/protocol.ts** checks message shape, endpoints and candidate type. JS session numbers discard callbacks from old sockets. Call IDs isolate late answers and hangups.
- **src/MediaCall.ts** creates one native peer connection per call, queues ICE until remote SDP is set and attaches streams to native RTCView components. Video requests 640 × 480 at 24 fps. The native camera track handles switching.
- **android/app/src/main/java/com/locallink** contains the Kotlin bridge. The server accepts one guest. The main looper serializes events and the server stops on a worker thread. Discovery registers or browses `_locallink._tcp.`. Audio focus and communication mode are scoped to a call.

## Ownership and cleanup

| Resource | Owner | Lifetime |
| --- | --- | --- |
| Screen state | [App](../App.tsx) subscribes to [Session](../src/Session.ts) | One session store across screen changes |
| Discovery | [Discovery.kt](../android/app/src/main/java/com/locallink/Discovery.kt) | Advertise while hosting or browse while choosing a room |
| Signaling | [LinkModule.kt](../android/app/src/main/java/com/locallink/LinkModule.kt) via [bridge.ts](../src/bridge.ts) | One WebSocket per connected guest, shared across calls |
| Media | [MediaCall](../src/MediaCall.ts) | One peer and local stream per accepted call |
| Audio route and focus | [CallAudio.kt](../android/app/src/main/java/com/locallink/CallAudio.kt) | Acquired during media startup and restored on teardown |

## Lifecycle and network boundaries

- An unanswered call expires after 35 seconds. Negotiation has 25 seconds. A temporary WebRTC disconnect has a 10-second recovery window. A lost socket ends media. The guest retries the same room up to four times with increasing delays. If the host restarts or changes IP, rediscover it. Rejoining requires a new call and acceptance.
- Moving to the background disables outgoing tracks and remote playback. Returning restores the user's selections. Audio focus loss pauses audio. This is a foreground demo without a background call service or system incoming-call notifications. Android may terminate a background process.
- Permission refusal shows guidance and a settings shortcut. Hangup stops capture before closing the peer, releases local media and clears call timers. Audio routing is restored on the WebRTC closed event with a six-second fallback. A late event cannot reset a new call. Leaving the room also removes NSD callbacks and closes sockets.
- Use a **trusted private network**. The ID identifies a room and is advertised publicly on that LAN. It is not a password. WebSocket signaling is plaintext and does not authenticate peers. WebRTC protects media in transit, but untrusted signaling can compromise peer identity. There is no relay fallback. Client isolation, multicast filtering, VPNs and some hotspot implementations may block discovery or direct calls. Manual entry helps only when unicast traffic is allowed. Manual endpoints are limited to private IPv4 ranges.
