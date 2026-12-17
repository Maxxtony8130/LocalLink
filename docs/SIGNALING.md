# Signaling and call flow

[Quick start](../README.md) · [Architecture](ARCHITECTURE.md) · [Test record](TESTING.md)

The host keeps one WebSocket open for room and call control. The guest initiates calls. Both peers exchange media directly after the host accepts.

```mermaid
sequenceDiagram
    participant G as Guest
    participant H as Host
    H->>H: Listen on TCP 8989 and advertise with NSD
    G->>G: Discover a room or enter a private IPv4 address
    G->>H: Open WebSocket /link and send hello
    H-->>G: welcome with room ID
    G->>G: Request camera and microphone permissions
    G->>H: ring with call ID
    alt Host declines
        H-->>G: reject
    else Host accepts
        H->>H: Request permissions and open media
        H-->>G: accept
        G->>G: Open media and create offer
        G->>H: SDP offer
        H-->>G: SDP answer
        Note over G,H: Both peers send ICE candidates as they become available
        G->>H: Direct WebRTC audio and video
        H->>G: Direct WebRTC audio and video
        Note over G,H: Either peer can report track changes or end the call
        G->>H: end (guest hangup example)
    end
    Note over G,H: Room stays connected for redial
```

## Connection handling

1. Android NSD publishes the service as `_locallink._tcp.`. Manual entry bypasses discovery. The host accepts one guest on `ws://<private-ip>:8989/link`. The guest checks the returned room ID against the selected room.
2. [The decoder](../src/protocol.ts) validates JSON messages. Call messages carry a nonempty call ID. [Session](../src/Session.ts) checks the active call and drops native events from obsolete connections.
3. [MediaCall](../src/MediaCall.ts) uses an empty ICE server list. Both sides exchange host candidates. Early candidates wait for the remote description. SDP and ICE processing are serialized so a hangup can cancel pending work.
4. A lost WebSocket tears down the call. The host waits for a guest. The guest retries a known room, checks its ID again and waits for a new call request after reconnecting.

| Event | Limit and outcome |
| --- | --- |
| Guest fails to send hello | Host closes that socket after 6 seconds |
| Guest join stalls | Guest abandons the attempt after 7.5 seconds |
| No answer | Ring expires after 35 seconds |
| Media negotiation stalls | Call ends after 25 seconds |
| WebRTC temporarily disconnects | Allow 10 seconds for recovery while signaling remains available |
| Known room disconnects | Retry after 1, 2, 3 and 4 seconds between attempts, then show the offline screen |
