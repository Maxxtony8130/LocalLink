import React, { useEffect, useState, useSyncExternalStore } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Keyboard,
  Linking,
  Pressable,
  ScrollView,
  StatusBar,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  CameraOff,
  Check,
  Mic,
  MicOff,
  PhoneOff,
  Plus,
  RefreshCw,
  ScanLine,
  SwitchCamera,
  Video,
  Wifi,
  Radio,
  type LucideIcon,
} from 'lucide-react-native';
import { RTCView } from 'react-native-webrtc';
import { Artwork } from './src/Artwork';
import { Session, State } from './src/Session';
import { endpoint } from './src/protocol';
import { s, blue, ink, lime, muted, red, white } from './src/styles';

const session = new Session();

type Action = {
  label: string;
  onPress: () => void;
  icon?: LucideIcon;
  secondary?: boolean;
  danger?: boolean;
  disabled?: boolean;
};
function Button({
  label,
  onPress,
  icon: Icon,
  secondary,
  danger,
  disabled,
}: Action) {
  const tint = secondary ? ink : white;
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        s.button,
        secondary && { backgroundColor: '#EAE9F6' },
        danger && { backgroundColor: red },
        (disabled || pressed) && s.pressed,
      ]}
    >
      {Icon && <Icon size={21} color={tint} />}
      <Text style={[s.label, { color: tint }]}>{label}</Text>
    </Pressable>
  );
}
function Mode({ host = false }: { host?: boolean }) {
  const Icon = host ? Plus : ScanLine;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={host ? session.host : session.browse}
      style={({ pressed }) => [
        s.mode,
        { backgroundColor: host ? blue : '#E9E7FF' },
        pressed && s.pressed,
      ]}
    >
      <View style={[s.badge, { backgroundColor: host ? lime : white }]}>
        <Icon color={host ? ink : blue} size={25} />
      </View>
      <View style={s.flex}>
        <Text style={[s.title, host && s.primary]}>
          {host ? 'Host a room' : 'Join a room'}
        </Text>
        <Text style={[s.small, host && s.paleText]}>
          {host ? 'Wait for a call' : 'Find a nearby host'}
        </Text>
      </View>
      <ArrowRight color={host ? white : blue} size={23} />
    </Pressable>
  );
}
function Home() {
  return (
    <>
      <View style={s.row}>
        <View style={s.logo}>
          <Video size={24} color={white} fill={white} />
        </View>
        <Text style={s.brand}>LocalLink</Text>
      </View>
      <View style={s.center}>
        <View style={s.art}>
          <Artwork />
        </View>
        <Text style={s.heading}>
          Video calls,{'\n'}
          <Text style={{ color: blue }}>right here.</Text>
        </Text>
        <Text style={s.body}>
          Connect two phones on the same Wi-Fi network or mobile hotspot.
        </Text>
      </View>
      <View style={s.actions}>
        <Mode host />
        <Mode />
      </View>
      <View style={s.footer}>
        <Wifi size={17} color={muted} />
        <Text style={s.small}>No internet required</Text>
      </View>
    </>
  );
}
function Browse({ state }: { state: State }) {
  const [ip, setIP] = useState(''),
    [port, setPort] = useState('8989'),
    [error, setError] = useState(false);
  function join() {
    const parsed = endpoint(ip, port);
    setError(!parsed);
    if (parsed) {
      Keyboard.dismiss();
      session.join(parsed);
    }
  }
  return (
    <>
      <View style={s.spread}>
        <Text style={s.title}>Nearby rooms</Text>
        <Pressable
          style={s.back}
          accessibilityLabel="Refresh rooms"
          accessibilityRole="button"
          onPress={session.browse}
        >
          <RefreshCw size={20} color={blue} />
        </Pressable>
      </View>
      {Object.values(state.rooms).map(room => (
        <Pressable
          key={room.room}
          accessibilityRole="button"
          style={({ pressed }) => [s.card, s.spread, pressed && s.pressed]}
          onPress={() => session.join(room)}
        >
          <View style={s.badge}>
            <Radio color={blue} />
          </View>
          <View style={s.flex}>
            <Text style={s.title}>{room.room}</Text>
            <Text style={s.small}>{room.ip}</Text>
          </View>
          <ArrowRight color={blue} />
        </Pressable>
      ))}
      {!Object.keys(state.rooms).length && (
        <View style={[s.card, s.center, s.scanning]}>
          <ActivityIndicator color={blue} />
          <Text style={s.label}>Looking for hosts…</Text>
          <Text style={s.body}>
            Start a room on the other phone and connect to the same Wi-Fi.
          </Text>
        </View>
      )}
      <View style={s.card}>
        <Text style={s.title}>Enter address manually</Text>
        <View style={s.row}>
          <View style={[s.flex, s.formField]}>
            <Text style={s.small}>Host IP address</Text>
            <TextInput
              value={ip}
              placeholder="192.168.1.5"
              placeholderTextColor={muted}
              style={s.field}
              onChangeText={setIP}
              keyboardType="decimal-pad"
              maxLength={15}
              accessibilityLabel="Host IP address"
            />
          </View>
          <View style={s.port}>
            <Text style={s.small}>Port</Text>
            <TextInput
              style={s.field}
              value={port}
              onChangeText={setPort}
              keyboardType="number-pad"
              maxLength={5}
              accessibilityLabel="Port"
              onSubmitEditing={join}
            />
          </View>
        </View>
        {error && (
          <Text style={[s.small, { color: red }]}>
            Enter a private IPv4 address and a port from 1 to 65535.
          </Text>
        )}
        <Button label="Connect" icon={ArrowRight} onPress={join} />
      </View>
    </>
  );
}
function Room({ state: v }: { state: State }) {
  const ready = v.page === 'ready';
  return (
    <>
      <View style={s.center}>
        <View style={s.halo}>
          {ready ? (
            <Check size={46} color={blue} />
          ) : (
            <Radio size={48} color={blue} />
          )}
        </View>
        <Text style={s.heading}>{ready ? 'Connected' : 'Room is open'}</Text>
        <Text style={s.body}>
          {ready
            ? v.host
              ? 'Your guest can now call you.'
              : 'You’re ready to call the host.'
            : 'Join this room from the other phone or enter the address below.'}
        </Text>
      </View>
      <View style={s.card}>
        <Text style={s.word}>ROOM ID</Text>
        <Text selectable style={s.number}>
          {v.room}
        </Text>
        <View style={s.divider} />
        <View style={s.spread}>
          <Text style={s.small}>Host IP</Text>
          <Text selectable style={[s.label, s.shrink]}>
            {v.address || 'Connect to Wi-Fi'}
          </Text>
        </View>
        <View style={s.spread}>
          <Text style={s.small}>Port</Text>
          <Text selectable style={s.label}>
            {v.port}
          </Text>
        </View>
      </View>
      {v.host ? (
        <View style={s.footer}>
          <ActivityIndicator color={blue} />
          <Text style={s.label}>
            {ready ? 'Waiting for a call' : 'Waiting for a guest'}
          </Text>
        </View>
      ) : (
        <Button
          disabled={v.busy}
          icon={Video}
          label="Start video call"
          onPress={session.proceed}
        />
      )}
      <Button
        secondary
        label={v.host ? 'Stop hosting' : 'Leave room'}
        onPress={session.leave}
      />
    </>
  );
}
function Pending({ state: v }: { state: State }) {
  const incoming = v.page === 'incoming',
    offline = v.page === 'offline';
  const title = incoming
    ? 'Incoming video call'
    : v.page === 'ringing'
    ? 'Calling host…'
    : v.page === 'retry'
    ? 'Reconnecting…'
    : offline
    ? 'Host unavailable'
    : v.page === 'starting'
    ? 'Opening room…'
    : 'Joining room…';
  return (
    <>
      <View style={s.center}>
        <View style={s.halo}>
          {offline ? (
            <Wifi size={42} color={blue} />
          ) : (
            <Video size={42} color={blue} />
          )}
        </View>
        <Text style={s.heading}>{title}</Text>
        <Text style={s.body}>{v.room ? 'Room ' + v.room : v.address}</Text>
        {v.page === 'retry' && (
          <Text style={s.small}>Attempt {v.attempt} of 4</Text>
        )}
        {!incoming && !offline && <ActivityIndicator color={blue} />}
      </View>
      {incoming && (
        <Button
          label="Accept"
          icon={Video}
          disabled={v.busy}
          onPress={session.proceed}
        />
      )}
      {offline && (
        <Button label="Try again" icon={RefreshCw} onPress={session.retry} />
      )}
      <Button
        label={incoming ? 'Decline' : offline ? 'Find another room' : 'Cancel'}
        secondary={!incoming}
        danger={incoming}
        onPress={session.back}
      />
    </>
  );
}
function Duration({ since }: { since: number }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);
  const t = Math.max(0, Math.floor((now - since) / 1000));
  return (
    <Text style={s.timer}>
      {String(Math.floor(t / 60)).padStart(2, '0')}:
      {String(t % 60).padStart(2, '0')}
    </Text>
  );
}
function Control({
  label,
  onPress,
  icon: Icon = Camera,
  danger,
  secondary,
  disabled,
}: Action) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [(pressed || disabled) && s.pressed]}
    >
      <View
        style={[
          s.control,
          secondary && { backgroundColor: white },
          danger && { backgroundColor: red },
        ]}
      >
        <Icon color={secondary ? ink : white} size={24} />
      </View>
      <Text style={s.controlText}>{label}</Text>
    </Pressable>
  );
}
function Call({ state: v }: { state: State }) {
  return (
    <SafeAreaView style={s.dark}>
      <StatusBar barStyle="light-content" />
      <View style={s.flex}>
        {v.remote && !v.remoteHidden ? (
          <RTCView objectFit="cover" streamURL={v.remote} style={s.remote} />
        ) : (
          <View style={s.center}>
            <CameraOff size={48} color={white} />
            <Text style={s.timer}>
              {v.remoteHidden ? 'Their camera is off' : 'Waiting for video…'}
            </Text>
          </View>
        )}
        <View style={[s.remote, s.callBody]}>
          <View style={s.pill}>
            <Wifi color={lime} size={17} />
            <Text style={s.timer}>
              {v.unstable
                ? 'Reconnecting…'
                : v.interrupted
                ? 'Audio paused'
                : v.note ||
                  (!v.since ? 'Connecting…' : v.host ? 'Guest' : 'Host')}
            </Text>
            {!!v.since && <Duration since={v.since} />}
            {v.remoteMuted && <MicOff color={white} size={16} />}
          </View>
          <View style={s.preview}>
            {v.local && !v.cameraOff ? (
              <RTCView
                streamURL={v.local}
                objectFit="cover"
                mirror={v.front}
                zOrder={1}
                style={s.remote}
              />
            ) : (
              <CameraOff size={23} color={white} />
            )}
          </View>
        </View>
      </View>
      <View style={s.toolbar}>
        <Control
          label={v.muted ? 'Unmute' : 'Mute'}
          icon={v.muted ? MicOff : Mic}
          secondary={v.muted}
          onPress={session.mute}
        />
        <Control
          label={v.cameraOff ? 'Show' : 'Hide'}
          icon={v.cameraOff ? CameraOff : Camera}
          secondary={v.cameraOff}
          onPress={session.video}
        />
        <Control
          label="Flip"
          icon={SwitchCamera}
          disabled={v.cameraOff || !v.local}
          onPress={session.flip}
        />
        <Control
          label="End"
          icon={PhoneOff}
          danger
          onPress={() => session.hangup()}
        />
      </View>
    </SafeAreaView>
  );
}

function Screen() {
  const state = useSyncExternalStore(session.subscribe, session.snapshot);
  useEffect(() => session.mount(), []);
  useEffect(() => {
    const back = BackHandler.addEventListener(
      'hardwareBackPress',
      session.back,
    );
    return () => back.remove();
  }, []);
  const { page } = state;
  if (page === 'negotiating' || page === 'live') return <Call state={state} />;
  return (
    <SafeAreaView style={s.safe}>
      <StatusBar barStyle="dark-content" />
      <ScrollView
        contentContainerStyle={s.wrap}
        keyboardShouldPersistTaps="handled"
      >
        {page !== 'home' && (
          <View style={s.row}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Back"
              style={s.back}
              onPress={session.back}
            >
              <ArrowLeft size={23} color={ink} />
            </Pressable>
            <Text style={s.title}>
              {state.host
                ? 'Host room'
                : page === 'browse'
                ? 'Join a room'
                : 'Guest'}
            </Text>
          </View>
        )}
        {!!state.note && (
          <View style={s.note} accessibilityLiveRegion="polite">
            <Text style={s.body}>{state.note}</Text>
            {state.settings && (
              <Pressable
                accessibilityRole="button"
                onPress={() => Linking.openSettings()}
              >
                <Text style={s.link}>Open settings</Text>
              </Pressable>
            )}
          </View>
        )}
        {page === 'home' ? (
          <Home />
        ) : page === 'browse' ? (
          <Browse state={state} />
        ) : page === 'waiting' || page === 'ready' ? (
          <Room state={state} />
        ) : (
          <Pending state={state} />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
export default function App() {
  return (
    <SafeAreaProvider>
      <Screen />
    </SafeAreaProvider>
  );
}
