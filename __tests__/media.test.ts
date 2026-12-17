import {
  mediaDevices,
  MediaStream,
  RTCPeerConnection,
} from 'react-native-webrtc';
import { defaults, MediaCall } from '../src/MediaCall';
import { link } from '../src/bridge';

jest.mock('../src/bridge', () => ({ link: { inCall: jest.fn() } }));
jest.mock('react-native-webrtc', () => ({
  RTCPeerConnection: jest.fn(),
  mediaDevices: { getUserMedia: jest.fn() },
}));

function setup() {
  const listeners: Record<string, () => void> = {};
  const pc = {
    signalingState: 'stable',
    addEventListener: jest.fn((event: string, callback: () => void) => {
      listeners[event] = callback;
    }),
    addTrack: jest.fn(),
    addIceCandidate: jest.fn(),
    close: jest.fn(),
    setRemoteDescription: jest.fn(),
    setLocalDescription: jest.fn(),
    createAnswer: jest.fn().mockResolvedValue({ type: 'answer', sdp: 'v=0' }),
  };
  jest
    .mocked(RTCPeerConnection)
    .mockImplementation(() => pc as unknown as RTCPeerConnection);
  const audio = { enabled: true, stop: jest.fn() };
  const video = { enabled: true, stop: jest.fn(), applyConstraints: jest.fn() };
  const release = jest.fn();
  const stream = {
    getTracks: () => [audio, video],
    getVideoTracks: () => [video],
    getAudioTracks: () => [audio],
    release,
    toURL: () => 'local',
  } as unknown as MediaStream;
  jest.mocked(mediaDevices.getUserMedia).mockResolvedValue(stream);
  const send = jest.fn();
  const call = new MediaCall(send, jest.fn(), jest.fn(), jest.fn(), jest.fn());
  const closed = () => {
    pc.signalingState = 'closed';
    listeners.signalingstatechange();
  };
  return { call, pc, audio, video, release, send, closed };
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers();
});
afterEach(() => {
  jest.runOnlyPendingTimers();
  jest.useRealTimers();
});

test('callee queues early ICE and answers once, with no ICE service', async () => {
  const { call, pc, send } = setup();
  expect(RTCPeerConnection).toHaveBeenCalledWith({ iceServers: [] });
  await call.start(false);
  const ice = {
    candidate: 'candidate:1 1 udp 123 10.0.2.16 1234 typ host',
    sdpMLineIndex: 0,
  };
  await call.candidate(ice);
  expect(pc.addIceCandidate).not.toHaveBeenCalled();
  await call.remote('offer', 'v=0');
  await call.remote('offer', 'v=0');
  expect(pc.addIceCandidate).toHaveBeenCalledWith(ice);
  expect(pc.createAnswer).toHaveBeenCalledTimes(1);
  expect(send).toHaveBeenCalledWith({ kind: 'answer', sdp: 'v=0' });
  call.close();
});
test('focus loss and background transitions preserve user control choices', async () => {
  const { call, video, audio, send, pc, release, closed } = setup();
  await call.start(false);
  call.setTracks({ ...defaults, interrupted: true }, true);
  expect(audio.enabled).toBe(false);
  expect(video.enabled).toBe(true);
  call.setTracks(defaults, false);
  expect(send).toHaveBeenLastCalledWith({
    kind: 'tracks',
    audio: false,
    video: false,
  });
  call.setTracks({ ...defaults, muted: true }, true);
  expect(audio.enabled).toBe(false);
  expect(video.enabled).toBe(true);
  call.close();
  expect(pc.close).toHaveBeenCalledTimes(1);
  expect(video.stop).toHaveBeenCalled();
  expect(audio.stop).toHaveBeenCalled();
  expect(release).toHaveBeenCalledTimes(1);
  expect(link.inCall).not.toHaveBeenCalledWith(false);
  closed();
  expect(link.inCall).toHaveBeenLastCalledWith(false);
});
test('hangup while waiting for capture releases the late stream without attaching it', async () => {
  const { call, release, pc } = setup();
  const opening = call.start(true);
  call.close();
  await opening;
  expect(release).toHaveBeenCalledTimes(1);
  expect(pc.addTrack).not.toHaveBeenCalled();
});

test('stop capture before peer shutdown and restore audio once if close event is lost', async () => {
  const { call, pc, video, audio, closed } = setup();
  await call.start(false);
  call.close();
  call.close();
  expect(pc.close).toHaveBeenCalledTimes(1);
  for (const track of [video, audio]) {
    expect(track.stop.mock.invocationCallOrder[0]).toBeLessThan(
      pc.close.mock.invocationCallOrder[0],
    );
  }
  jest.advanceTimersByTime(6000);
  expect(link.inCall).toHaveBeenLastCalledWith(false);
  closed();
  expect(link.inCall).toHaveBeenCalledTimes(2);
});
test('late close cannot release audio routing for a new call', async () => {
  const first = setup();
  await first.call.start(false);
  first.call.close();
  const second = setup();
  await second.call.start(false);
  first.closed();
  expect(link.inCall).not.toHaveBeenCalledWith(false);
  second.call.close();
  second.closed();
  expect(link.inCall).toHaveBeenLastCalledWith(false);
});
