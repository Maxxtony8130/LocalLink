export type Endpoint = { ip: string; port: number; room?: string };
export function endpoint(ip: string, port: string): Endpoint | null {
  const octets = ip.trim().split('.');
  if (
    octets.length !== 4 ||
    octets.some(x => !/^(0|[1-9]\d{0,2})$/.test(x) || +x > 255)
  )
    return null;
  const [a, b] = octets.map(Number);
  if (
    !(a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168))
  )
    return null;
  if (!/^\d{1,5}$/.test(port) || +port < 1 || +port > 65535) return null;
  return { ip: ip.trim(), port: +port };
}

export type Ice = {
  candidate: string;
  sdpMid?: string | null;
  sdpMLineIndex?: number | null;
};
export type Payload =
  | { kind: 'hello' }
  | { kind: 'welcome'; room: string }
  | { kind: 'ring' | 'accept' | 'reject' | 'end' }
  | { kind: 'offer' | 'answer'; sdp: string }
  | { kind: 'ice'; ice: Ice }
  | { kind: 'tracks'; audio: boolean; video: boolean };
export type Signal = Payload & { call: string };

export function decode(raw: string): Signal | null {
  try {
    const m = JSON.parse(raw);
    if (typeof m?.call !== 'string' || m.call.length > 40) return null;
    if (m.kind === 'hello') return m;
    if (
      m.kind === 'welcome' &&
      typeof m.room === 'string' &&
      /^[A-F0-9]{8}$/.test(m.room)
    )
      return m;
    if (!m.call) return null;
    switch (m.kind) {
      case 'ring':
      case 'accept':
      case 'reject':
      case 'end':
        return m;
      case 'offer':
      case 'answer':
        return typeof m.sdp === 'string' && m.sdp.startsWith('v=0') ? m : null;
      case 'tracks':
        return typeof m.audio === 'boolean' && typeof m.video === 'boolean'
          ? m
          : null;
      case 'ice': {
        const i = m.ice;
        return typeof i?.candidate === 'string' &&
          i.candidate.length < 2048 &&
          / typ host( |$)/.test(i.candidate) &&
          (i.sdpMid == null || typeof i.sdpMid === 'string') &&
          Number.isInteger(i.sdpMLineIndex)
          ? m
          : null;
      }
      default:
        return null;
    }
  } catch {
    return null;
  }
}
