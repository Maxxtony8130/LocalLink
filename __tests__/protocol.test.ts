import { decode, endpoint } from '../src/protocol';
test.each(['10.0.2.16', '192.168.43.1', '172.16.255.1', '172.31.0.1'])(
  'local host %s',
  ip => {
    expect(endpoint(ip, '8989')).toEqual({ ip, port: 8989 });
  },
);
test.each([
  '0.0.0.0',
  '127.0.0.1',
  '172.32.0.1',
  '10.0.0.256',
  '10.1.02.3',
  '8.8.8.8',
  'localhost',
  '10.0.1',
])('reject %s', ip => {
  expect(endpoint(ip, '8989')).toBeNull();
});
test.each(['0', '-1', '1.5', '65536', ''])('reject port "%s"', port =>
  expect(endpoint('10.1.2.3', port)).toBeNull(),
);
test('only accept structured local candidates', () => {
  const make = (type: string) =>
    JSON.stringify({
      kind: 'ice',
      call: 'one',
      ice: {
        candidate: 'candidate:1 1 udp 123 10.0.2.16 1234 typ ' + type,
        sdpMLineIndex: 0,
      },
    });
  expect(decode(make('relay'))).toBeNull();
  expect(decode(make('host'))?.kind).toBe('ice');
  expect(decode('oops')).toBeNull();
  expect(decode('{"kind":"end","call":""}')).toBeNull();
});
