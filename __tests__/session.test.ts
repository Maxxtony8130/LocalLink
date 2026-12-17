import { Session } from '../src/Session';
import { link, LinkEvent, permissions, subscribeLink } from '../src/bridge';
jest.mock('../src/bridge', () => ({
  link: {
    host: jest.fn(),
    browse: jest.fn(),
    connect: jest.fn(),
    send: jest.fn(),
    stop: jest.fn(),
    drop: jest.fn(),
  },
  permissions: jest.fn(),
  subscribeLink: jest.fn(() => ({ remove: jest.fn() })),
}));
jest.mock('../src/MediaCall', () => ({ defaults: {}, MediaCall: jest.fn() }));
let session: Session;
let event: (e: LinkEvent) => void;
let unmount: () => void;
beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  session = new Session();
  unmount = session.mount();
  event = jest.mocked(subscribeLink).mock.calls[0][0];
});
afterEach(() => {
  unmount();
  jest.useRealTimers();
});
function receive(data: object) {
  event({
    id: 1,
    type: 'message',
    data: JSON.stringify({ call: '', ...data }),
  });
}
function client() {
  session.join({ ip: '10.0.2.16', port: 8989 });
  event({ id: 1, type: 'open', data: '' });
  receive({ kind: 'welcome', room: 'AABBCCDD' });
}
test('reject, ignore late events, cancel timers on exit', () => {
  session.host();
  event({ id: 1, type: 'hosting', data: 'AABBCCDD|10.0.2.16|8989' });
  receive({ kind: 'hello' });
  receive({ kind: 'ring', call: '123' });
  expect(session.snapshot().page).toBe('incoming');
  session.hangup();
  expect(link.send).toHaveBeenLastCalledWith(
    1,
    JSON.stringify({ kind: 'reject', call: '123' }),
  );
  session.leave();
  receive({ kind: 'ring', call: '456' });
  jest.runOnlyPendingTimers();
  expect(session.snapshot().page).toBe('home');
});
test('permissions denied then granted, timeout releases caller', async () => {
  client();
  jest
    .mocked(permissions)
    .mockResolvedValueOnce(false)
    .mockResolvedValueOnce(true);
  await session.proceed();
  expect(session.snapshot().settings).toBe(true);
  await session.proceed();
  expect(session.snapshot().page).toBe('ringing');
  receive({ kind: 'end', call: 'stale' });
  expect(session.snapshot().page).toBe('ringing');
  jest.advanceTimersByTime(35001);
  expect(session.snapshot().page).toBe('ready');
});
test('a lost connection re-joins only the same room', () => {
  client();
  event({ id: 1, type: 'closed', data: '' });
  expect(session.snapshot().page).toBe('retry');
  jest.advanceTimersByTime(1000);
  expect(link.connect).toHaveBeenCalledTimes(2);
  event({
    id: 3,
    type: 'message',
    data: JSON.stringify({ kind: 'welcome', call: '', room: '01234567' }),
  });
  expect(session.snapshot().page).toBe('browse');
});
test('leaving cancels reconnection', () => {
  client();
  event({ id: 1, type: 'closed', data: '' });
  session.leave();
  jest.advanceTimersByTime(30000);
  expect(link.connect).toHaveBeenCalledTimes(1);
});
