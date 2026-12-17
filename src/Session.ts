import { AppState } from 'react-native';
import { link, LinkEvent, permissions, subscribeLink } from './bridge';
import { defaults, MediaCall } from './MediaCall';
import { decode, endpoint, Endpoint, Payload, Signal } from './protocol';

type Page =
  | 'home'
  | 'browse'
  | 'joining'
  | 'starting'
  | 'waiting'
  | 'ready'
  | 'ringing'
  | 'incoming'
  | 'negotiating'
  | 'live'
  | 'retry'
  | 'offline';
export type State = typeof defaults & {
  page: Page;
  host: boolean;
  room: string;
  address: string;
  port: string;
  rooms: Record<string, Endpoint>;
  note: string;
  settings: boolean;
  busy: boolean;
  since: number;
  attempt: number;
};
const initial: State = {
  ...defaults,
  page: 'home',
  host: false,
  room: '',
  address: '',
  port: '8989',
  rooms: {},
  note: '',
  settings: false,
  busy: false,
  since: 0,
  attempt: 0,
};
type Timer = ReturnType<typeof setTimeout>;

// One room per process, one active call per room. Ignore events from retired sockets and calls.
export class Session {
  private state = initial;
  private listeners = new Set<() => void>();
  private id = 0;
  private call = '';
  private target?: Endpoint;
  private media?: MediaCall;
  private timeout?: Timer;
  private callTimeout?: Timer;
  private foreground = true;
  private queue = Promise.resolve();

  snapshot = () => this.state;
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  private set(patch: Partial<State>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach(fn => fn());
  }
  mount = () => {
    const events = subscribeLink(this.event);
    const lifecycle = AppState.addEventListener('change', status => {
      this.foreground = status === 'active';
      this.tracks();
      if (this.foreground && this.state.page === 'offline') this.retry();
    });
    return () => {
      events.remove();
      lifecycle.remove();
      this.leave();
    };
  };

  leave = () => {
    this.clearCall();
    clearTimeout(this.timeout);
    this.id++;
    link.stop();
    this.target = undefined;
    this.set(initial);
  };
  back = () => {
    if (this.state.page === 'home') return false;
    if (this.call) this.hangup();
    else if (['joining', 'offline', 'retry'].includes(this.state.page))
      this.browse();
    else this.leave();
    return true;
  };
  host = () => {
    this.set({ ...initial, host: true, page: 'starting' });
    link.host(++this.id);
  };
  browse = () => {
    clearTimeout(this.timeout);
    this.target = undefined;
    this.set({ ...initial, page: 'browse' });
    link.browse(++this.id);
  };
  join = (target: Endpoint, attempt = 0) => {
    clearTimeout(this.timeout);
    this.target = target;
    this.set({
      ...initial,
      page: attempt ? 'retry' : 'joining',
      attempt,
      address: target.ip,
      port: String(target.port),
      room: target.room || '',
    });
    link.connect(++this.id, target.ip, target.port);
    this.timeout = setTimeout(() => this.disconnected(), 7500);
  };
  retry = () => {
    if (this.target) this.join(this.target);
  };
  private disconnected() {
    clearTimeout(this.timeout);
    this.clearCall();
    if (this.state.host) {
      this.set({
        page: 'waiting',
        note: 'Device disconnected. Waiting for a new connection.',
      });
      return;
    }
    this.id++;
    link.stop();
    const target = this.target;
    if (!target) return;
    const attempt = this.state.attempt + 1;
    if (!target.room || attempt > 4) {
      this.set({
        page: 'offline',
        note: 'Check the host address and make sure both phones are on the same network.',
      });
      return;
    }
    this.set({ page: 'retry', attempt });
    this.timeout = setTimeout(
      () => this.join(target, attempt),
      Math.min(5000, attempt * 1000),
    );
  }
  private event = ({ id, type, data }: LinkEvent) => {
    if (id !== this.id) return;
    const [name, address, port] = data.split('|');
    switch (type) {
      case 'hosting':
        this.set({ page: 'waiting', room: name, address, port });
        break;
      case 'addresses':
        this.set({ address: data });
        break;
      case 'discoveryError':
        this.set({ note: 'Discovery unavailable. Use the host IP address.' });
        break;
      case 'error':
        this.leave();
        this.set({ note: data });
        break;
      case 'found': {
        const found = endpoint(address, port);
        if (found && /^LocalLink-[A-F0-9]{8}$/.test(name))
          this.set({
            rooms: {
              ...this.state.rooms,
              [name]: { ...found, room: name.slice(10) },
            },
          });
        break;
      }
      case 'lost': {
        const rooms = { ...this.state.rooms };
        delete rooms[data];
        this.set({ rooms });
        break;
      }
      case 'open':
        if (this.state.host)
          this.timeout = setTimeout(() => link.drop(id), 6000);
        else this.send({ kind: 'hello' });
        break;
      case 'closed':
        this.disconnected();
        break;
      case 'focus':
        this.set({ interrupted: data !== 'true' });
        this.tracks();
        break;
      case 'message': {
        const message = decode(data);
        if (message) this.receive(message);
      }
    }
  };
  private send(payload: Payload) {
    link.send(this.id, JSON.stringify({ ...payload, call: this.call }));
  }
  private receive(m: Signal) {
    const { host, page, room } = this.state;
    if (host && page === 'waiting' && m.kind === 'hello') {
      clearTimeout(this.timeout);
      this.send({ kind: 'welcome', room });
      this.set({ page: 'ready', note: '' });
      return;
    }
    if (
      !host &&
      (page === 'joining' || page === 'retry') &&
      m.kind === 'welcome' &&
      this.target
    ) {
      if (this.target.room && m.room !== this.target.room) {
        this.browse();
        this.set({
          note: 'The host started a different room. Select it again.',
        });
        return;
      }
      clearTimeout(this.timeout);
      this.target.room = m.room;
      this.set({
        page: 'ready',
        room: m.room,
        note: this.state.attempt
          ? 'Reconnected. Start a new call when ready.'
          : '',
        attempt: 0,
      });
      return;
    }
    if (host && page === 'ready' && m.kind === 'ring' && this.foreground) {
      this.call = m.call;
      this.set({ page: 'incoming', note: '', settings: false });
      this.deadline(35000, 'Missed call');
      return;
    }
    if (!this.call || m.call !== this.call) return;
    if (m.kind === 'end' || m.kind === 'reject') {
      this.finish(m.kind === 'reject' ? 'Call declined' : 'Call ended');
      return;
    }
    if (!host && page === 'ringing' && m.kind === 'accept') {
      this.startMedia(true);
      return;
    }
    const media = this.media;
    if (!media) return;
    if (m.kind === 'tracks') {
      this.set({ remoteHidden: !m.video, remoteMuted: !m.audio });
      return;
    }
    // Keep SDP and trickled ICE ordered, without delaying hangup or cancellation.
    this.queue = this.queue
      .then(async () => {
        if (this.media !== media) return;
        if (m.kind === 'ice') await media.candidate(m.ice);
        else if ((host && m.kind === 'offer') || (!host && m.kind === 'answer'))
          await media.remote(m.kind, m.sdp);
      })
      .catch(() => {
        if (this.media === media)
          this.hangup('Could not negotiate media. Try again.');
      });
  }
  private deadline(ms: number, note: string) {
    clearTimeout(this.callTimeout);
    this.callTimeout = setTimeout(() => this.hangup(note), ms);
  }
  proceed = async () => {
    const { page, host, busy } = this.state;
    if (busy || (host ? page !== 'incoming' : page !== 'ready')) return;
    const id = this.id,
      call = this.call;
    this.set({ busy: true, note: '', settings: false });
    const allowed = await permissions().catch(() => false);
    if (id !== this.id || call !== this.call || this.state.page !== page)
      return;
    this.set({ busy: false });
    if (!allowed) {
      if (host) this.hangup();
      this.set({
        note: 'Allow camera and microphone access to make a video call.',
        settings: true,
      });
      return;
    }
    if (host) this.startMedia(false);
    else {
      this.call = Date.now().toString(36);
      this.set({ page: 'ringing' });
      this.send({ kind: 'ring' });
      this.deadline(35000, 'No answer');
    }
  };
  private async startMedia(caller: boolean) {
    this.set({ page: 'negotiating' });
    this.deadline(
      25000,
      'Media timed out. Check that the network allows device-to-device traffic.',
    );
    const call = this.call;
    try {
      const media = new MediaCall(
        m => {
          if (this.call === call) this.send(m);
        },
        patch => {
          if (this.call === call) this.set(patch);
        },
        () => {
          clearTimeout(this.callTimeout);
          this.set({
            page: 'live',
            since: this.state.since || Date.now(),
            unstable: false,
          });
          this.tracks();
        },
        () => {
          this.set({ unstable: true });
          this.deadline(10000, 'Media disconnected');
        },
        () => this.hangup('Media connection failed'),
      );
      this.media = media;
      await media.start(caller);
      if (media !== this.media) return;
      if (!caller) this.send({ kind: 'accept' });
      this.tracks();
    } catch {
      if (call === this.call)
        this.hangup(
          'Could not access the camera or microphone. Check permissions and try again.',
        );
    }
  }
  private tracks() {
    this.media?.setTracks(this.state, this.foreground);
  }
  mute = () => {
    this.set({ muted: !this.state.muted });
    this.tracks();
  };
  video = () => {
    this.set({ cameraOff: !this.state.cameraOff });
    this.tracks();
  };
  flip = () => {
    this.media
      ?.flip(this.state.front)
      .catch(() => this.set({ note: 'Camera switch unavailable' }));
  };
  private clearCall() {
    clearTimeout(this.callTimeout);
    this.call = '';
    this.media?.close();
    this.media = undefined;
    this.queue = Promise.resolve();
    this.set({ ...defaults, since: 0, busy: false, settings: false });
  }
  private finish(note: string) {
    this.clearCall();
    this.set({ page: 'ready', note });
  }
  hangup = (note = 'Call ended') => {
    if (!this.call) return;
    this.send({ kind: this.state.page === 'incoming' ? 'reject' : 'end' });
    this.finish(note);
  };
}
