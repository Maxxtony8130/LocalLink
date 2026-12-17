import {
  MediaStream,
  mediaDevices,
  RTCPeerConnection,
} from 'react-native-webrtc';
import { link } from './bridge';
import type { Ice, Payload } from './protocol';

const camera = (front: boolean) => ({
  facingMode: front ? 'user' : 'environment',
  width: 640,
  height: 480,
  frameRate: 24,
});
export type MediaState = {
  local: string;
  remote: string;
  front: boolean;
  muted: boolean;
  cameraOff: boolean;
  remoteMuted: boolean;
  remoteHidden: boolean;
  interrupted: boolean;
  unstable: boolean;
};
export const defaults: MediaState = {
  local: '',
  remote: '',
  front: true,
  muted: false,
  cameraOff: false,
  remoteMuted: false,
  remoteHidden: false,
  interrupted: false,
  unstable: false,
};

export class MediaCall {
  // Android audio routing is shared. A late close must never reset a newer call.
  private static audioOwner?: MediaCall;
  private audioFallback?: ReturnType<typeof setTimeout>;
  private pc = new RTCPeerConnection({ iceServers: [] });
  private stream?: MediaStream;
  private closed = false;
  private pending: Ice[] = [];
  private negotiated = false;
  private switching = false;
  private remoteStream?: MediaStream;

  constructor(
    private send: (message: Payload) => void,
    private update: (state: Partial<MediaState>) => void,
    onConnect: () => void,
    onLoss: () => void,
    onFailure: () => void,
  ) {
    const pc = this.pc;
    pc.addEventListener('signalingstatechange', () => {
      if (pc.signalingState === 'closed') this.restoreAudio();
    });
    pc.addEventListener('icecandidate', ({ candidate }) => {
      if (
        !this.closed &&
        candidate &&
        / typ host( |$)/.test(candidate.candidate)
      ) {
        send({ kind: 'ice', ice: candidate.toJSON() });
      }
    });
    pc.addEventListener('track', ({ streams }) => {
      if (this.closed || !streams[0]) return;
      this.remoteStream = streams[0];
      update({ remote: streams[0].toURL() });
    });
    pc.addEventListener('connectionstatechange', () => {
      if (this.closed) return;
      if (pc.connectionState === 'connected') onConnect();
      if (pc.connectionState === 'disconnected') onLoss();
      if (pc.connectionState === 'failed') onFailure();
    });
  }

  async start(caller: boolean) {
    MediaCall.audioOwner = this;
    link.inCall(true);
    const stream = await mediaDevices.getUserMedia({
      audio: true,
      video: camera(true),
    });
    if (this.closed) {
      stream.release();
      return;
    }
    this.stream = stream;
    if (!stream.getVideoTracks().length || !stream.getAudioTracks().length)
      throw new Error('Missing media track');
    stream.getTracks().forEach(track => this.pc.addTrack(track, stream));
    this.update({ local: stream.toURL() });
    if (caller) await this.describe('offer');
  }

  private async describe(kind: 'offer' | 'answer') {
    const description =
      kind === 'offer'
        ? await this.pc.createOffer()
        : await this.pc.createAnswer();
    if (this.closed) return;
    await this.pc.setLocalDescription(description);
    if (!this.closed) this.send({ kind, sdp: description.sdp });
  }

  async remote(kind: 'offer' | 'answer', sdp: string) {
    if (this.closed || this.negotiated) return;
    this.negotiated = true;
    await this.pc.setRemoteDescription({ type: kind, sdp });
    if (this.closed) return;
    for (const ice of this.pending.splice(0))
      await this.pc.addIceCandidate(ice);
    if (!this.closed && kind === 'offer') await this.describe('answer');
  }

  async candidate(ice: Ice) {
    if (this.closed) return;
    if (this.pc.remoteDescription) await this.pc.addIceCandidate(ice);
    else if (this.pending.length < 64) this.pending.push(ice);
  }

  setTracks(state: MediaState, foreground: boolean) {
    if (!this.stream) return;
    const audio = foreground && !state.muted && !state.interrupted;
    const video = foreground && !state.cameraOff;
    this.stream.getAudioTracks().forEach(t => {
      t.enabled = audio;
    });
    this.stream.getVideoTracks().forEach(t => {
      t.enabled = video;
    });
    this.remoteStream?.getAudioTracks().forEach(t => {
      t.enabled = foreground && !state.interrupted;
    });
    this.send({ kind: 'tracks', audio, video });
  }

  async flip(front: boolean) {
    if (this.switching || !this.stream) return;
    this.switching = true;
    try {
      await this.stream.getVideoTracks()[0].applyConstraints(camera(!front));
      if (!this.closed) this.update({ front: !front });
    } finally {
      this.switching = false;
    }
  }

  private restoreAudio() {
    clearTimeout(this.audioFallback);
    if (MediaCall.audioOwner !== this) return;
    MediaCall.audioOwner = undefined;
    link.inCall(false);
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    // Disable capture before the native peer close can block on AudioRecord.
    this.stream?.getVideoTracks().forEach(track => track.stop());
    this.stream?.getAudioTracks().forEach(track => track.stop());
    // Wait until WebRTC has shut down audio before restoring Android routing.
    // Bound the wait if the native closed event never arrives.
    this.audioFallback = setTimeout(() => this.restoreAudio(), 6000);
    this.pc.close();
    this.stream?.release();
    this.stream = undefined;
    this.remoteStream = undefined;
  }
}
