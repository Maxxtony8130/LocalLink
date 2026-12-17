import {
  NativeModules,
  DeviceEventEmitter,
  PermissionsAndroid,
} from 'react-native';

export const link: {
  host(id: number): void;
  browse(id: number): void;
  connect(id: number, ip: string, port: number): void;
  stop(): void;
  drop(id: number): void;
  send(id: number, message: string): void;
  inCall(active: boolean): void;
} = NativeModules.Link;
export type LinkEvent = { id: number; type: string; data: string };
export function subscribeLink(receive: (event: LinkEvent) => void) {
  return DeviceEventEmitter.addListener('LinkEvent', receive);
}
export async function permissions() {
  const { CAMERA, RECORD_AUDIO } = PermissionsAndroid.PERMISSIONS;
  const status = await PermissionsAndroid.requestMultiple([
    CAMERA,
    RECORD_AUDIO,
  ]);
  return [CAMERA, RECORD_AUDIO].every(
    key => status[key] === PermissionsAndroid.RESULTS.GRANTED,
  );
}
