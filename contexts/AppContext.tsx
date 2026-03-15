import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useMemo,
  useRef,
} from 'react';
import { Platform, Vibration } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { Buffer } from 'buffer';

import {
  PitchType,
  LocationNumber,
  SignalLogEntry,
  AppSettings,
  LastSignal,
  DEFAULT_SETTINGS,
  LOCATION_LABELS,
  PITCH_VIBRATION_PATTERNS,
  LOCATION_VIBRATION_PATTERNS,
} from '@/constants/types';

// =========================
// BLE CONFIG
// =========================
const BLE_ENABLED = true;           
const BLE_DEBUG = true;          

const BLE_DEVICE_NAME = 'WildcatsPitcher';
const BLE_SERVICE_UUID = 'B54AFC4C-6686-4073-A20A-818D41D0EB03';
const BLE_CHARACTERISTIC_UUID = '62C0C8AE-5B5C-4225-A335-7C02341C2EAA';

const SERVICE_UUID = BLE_SERVICE_UUID.toLowerCase();
const CHAR_UUID = BLE_CHARACTERISTIC_UUID.toLowerCase();

const LOGS_KEY = 'signal_logs_v3';
const SETTINGS_KEY = 'app_settings_v3';

type ConnStatus = 'connected' | 'disconnected' | 'reconnecting';

const PITCH_CODE: Record<PitchType, number> = {
  FASTBALL: 0,
  '2-SEAM': 1,
  CHANGEUP: 2,
  SLIDER: 3,
  CURVE: 4,
  OTHER: 5,
};

const RECEIVER_MODE_CODE: Record<'beep' | 'vibe' | 'both', number> = {
  beep: 1,
  vibe: 2,
  both: 3,
};

let _BleManager: any = null;
function getBleManager() {
  if (!BLE_ENABLED) return null;
  if (_BleManager) return _BleManager;

  try {
    const { BleManager } = require('react-native-ble-plx');
    _BleManager = new BleManager();
    return _BleManager;
  } catch (e) {
    console.warn('[BLE] react-native-ble-plx not available:', e);
    return null;
  }
}

function toBase64(str: string) {
  return Buffer.from(str, 'utf8').toString('base64');
}

function sleep(ms: number) {
  return new Promise(res => setTimeout(res, ms));
}

interface AppContextType {
  selectedPitch: PitchType | null;
  setSelectedPitch: (p: PitchType | null) => void;

  selectedLocation: LocationNumber | null;
  setSelectedLocation: (l: LocationNumber | null) => void;

  isConnected: boolean;
  connectionStatus: ConnStatus;

  settings: AppSettings;
  updateSettings: (partial: Partial<AppSettings>) => void;

  logs: SignalLogEntry[];
  clearLogs: () => void;
  resetSession: () => void;

  sendPitch: () => Promise<boolean>;
  sendLocation: () => Promise<boolean>;

  lastSignal: LastSignal | null;

  scanAndConnect: () => void;
  disconnectBle: () => void;
}

const AppContext = createContext<AppContextType | null>(null);

export function useApp(): AppContextType {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be inside AppProvider');
  return ctx;
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [selectedPitch, setSelectedPitch] = useState<PitchType | null>(null);
  const [selectedLocation, setSelectedLocation] = useState<LocationNumber | null>(null);

  const [isConnected, setIsConnected] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<ConnStatus>('disconnected');

  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [logs, setLogs] = useState<SignalLogEntry[]>([]);
  const [lastSignal, setLastSignal] = useState<LastSignal | null>(null);

  const bleDevice = useRef<any>(null);
  const notifySub = useRef<any>(null);
  const disconnectSub = useRef<any>(null);

  const isScanning = useRef(false);
  const connectLock = useRef(false);
  const reconnectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const bleEnabled = BLE_ENABLED && Platform.OS !== 'web';

  const log = (...args: any[]) => {
    if (BLE_DEBUG) console.log('[BLE]', ...args);
  };

  const saveSettings = useCallback(async (s: AppSettings) => {
    try { await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch {}
  }, []);

  const saveLogs = useCallback(async (l: SignalLogEntry[]) => {
    try { await AsyncStorage.setItem(LOGS_KEY, JSON.stringify(l)); } catch {}
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const [s, l] = await Promise.all([
          AsyncStorage.getItem(SETTINGS_KEY),
          AsyncStorage.getItem(LOGS_KEY),
        ]);
        if (s) setSettings(JSON.parse(s));
        if (l) setLogs(JSON.parse(l));
      } catch {}
    })();
  }, []);

  const disconnectBle = useCallback(async () => {
    const mgr = getBleManager();

    try { mgr?.stopDeviceScan(); } catch {}
    isScanning.current = false;

    try { notifySub.current?.remove?.(); } catch {}
    notifySub.current = null;

    try { disconnectSub.current?.remove?.(); } catch {}
    disconnectSub.current = null;

    try { await bleDevice.current?.cancelConnection?.(); } catch {}
    bleDevice.current = null;

    setIsConnected(false);
    setConnectionStatus('disconnected');
    log('Disconnected');
  }, []);

  const verifyGatt = useCallback(async (device: any) => {
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const services = await device.services();
        const serviceUuids = (services || []).map((s: any) => (s.uuid || '').toLowerCase());

        const svcOk = serviceUuids.includes(SERVICE_UUID);
        if (!svcOk) {
          log(`verifyGatt attempt ${attempt}: service not found. services=`, serviceUuids);
          await sleep(250);
          continue;
        }

        const chars = await device.characteristicsForService(SERVICE_UUID);
        const charUuids = (chars || []).map((c: any) => (c.uuid || '').toLowerCase());

        const chrOk = charUuids.includes(CHAR_UUID);
        if (!chrOk) {
          log(`verifyGatt attempt ${attempt}: char not found. chars=`, charUuids);
          await sleep(250);
          continue;
        }

        log('verifyGatt OK ');
        return true;
      } catch (e: any) {
        log(`verifyGatt attempt ${attempt}: error`, e?.message ?? e);
        await sleep(250);
      }
    }
    log('verifyGatt FAILED  (but we will keep connection and let write prove it)');
    return false;
  }, []);

  const startNotifyMonitor = useCallback((device: any) => {
    try { notifySub.current?.remove?.(); } catch {}
    notifySub.current = null;

    try {
      notifySub.current = device.monitorCharacteristicForService(
        SERVICE_UUID,
        CHAR_UUID,
        (error: any, characteristic: any) => {
          if (error) {
            log('Notify monitor error:', error?.message ?? error);
            return;
          }
          const raw = characteristic?.value;
          if (!raw) return;
          const txt = Buffer.from(raw, 'base64').toString('utf8');
          log('ACK from ESP32:', txt);
        }
      );
      log('Notify monitor started ');
    } catch (e: any) {
      log('Notify monitor failed:', e?.message ?? e);
    }
  }, []);

  const scanAndConnect = useCallback(() => {
    if (!bleEnabled) {
      setIsConnected(false);
      setConnectionStatus('disconnected');
      log('BLE disabled (web or BLE_ENABLED=false)');
      return;
    }

    const mgr = getBleManager();
    if (!mgr) {
      setIsConnected(false);
      setConnectionStatus('disconnected');
      log('No BleManager');
      return;
    }

    if (connectLock.current) {
      log('scanAndConnect ignored: connectLock active');
      return;
    }
    connectLock.current = true;

    (async () => {
      try {
        await disconnectBle(); 
        setConnectionStatus('reconnecting');

        const state = await mgr.state();
        log('BLE state:', state);
        if (state !== 'PoweredOn') {
          const sub = mgr.onStateChange((st: string) => {
            log('BLE state change:', st);
            if (st === 'PoweredOn') {
              sub.remove();
              connectLock.current = false;
              scanAndConnect();
            }
          }, true);
          connectLock.current = false;
          return;
        }

        if (isScanning.current) {
          connectLock.current = false;
          return;
        }
        isScanning.current = true;

        log('Scanning… looking for name=', BLE_DEVICE_NAME, 'service=', SERVICE_UUID);

        mgr.startDeviceScan(null, { allowDuplicates: false }, async (error: any, device: any) => {
          if (error) {
            log('Scan error:', error?.message ?? error);
            isScanning.current = false;
            setIsConnected(false);
            setConnectionStatus('disconnected');
            connectLock.current = false;
            return;
          }
          if (!device) return;

          const name = (device.name || device.localName || '').trim();
          const nameMatch = name === BLE_DEVICE_NAME;

          if (!nameMatch) return;

          try { mgr.stopDeviceScan(); } catch {}
          isScanning.current = false;

          try {
            log('Found device:', { id: device.id, name: device.name, localName: device.localName });

            const d = await device.connect();
            const dd = await d.discoverAllServicesAndCharacteristics();

            bleDevice.current = dd;

            disconnectSub.current = dd.onDisconnected((err: any) => {
              log('Device disconnected:', err?.message ?? err);
              bleDevice.current = null;
              try { notifySub.current?.remove?.(); } catch {}
              notifySub.current = null;
              setIsConnected(false);
              setConnectionStatus('disconnected');
            });

            setIsConnected(true);
            setConnectionStatus('connected');
            log('CONNECTED ');

            await verifyGatt(dd);
            startNotifyMonitor(dd);

            connectLock.current = false;
          } catch (e: any) {
            log('Connect/discover failed:', e?.message ?? e);
            setIsConnected(false);
            setConnectionStatus('disconnected');
            connectLock.current = false;
          }
        });

        setTimeout(() => {
          if (isScanning.current) {
            try { mgr.stopDeviceScan(); } catch {}
            isScanning.current = false;
            setIsConnected(false);
            setConnectionStatus('disconnected');
            log('Scan timeout');
          }
          connectLock.current = false;
        }, 12000);
      } catch (e: any) {
        log('scanAndConnect outer error:', e?.message ?? e);
        connectLock.current = false;
      }
    })();
  }, [bleEnabled, disconnectBle, startNotifyMonitor, verifyGatt]);

  useEffect(() => {
    if (!bleEnabled) return;

    if (!isConnected && connectionStatus !== 'reconnecting') {
      if (reconnectTimer.current) clearTimeout(reconnectTimer.current);
      reconnectTimer.current = setTimeout(() => scanAndConnect(), 4000);
    } else if (reconnectTimer.current) {
      clearTimeout(reconnectTimer.current);
      reconnectTimer.current = null;
    }

    return () => {
      if (reconnectTimer.current) clearTimeout(reconnectTimer.current);
    };
  }, [bleEnabled, isConnected, connectionStatus, scanAndConnect]);

  const updateSettings = useCallback((partial: Partial<AppSettings>) => {
    setSettings(prev => {
      const next = { ...prev, ...partial };
      saveSettings(next);
      return next;
    });
  }, [saveSettings]);

  const vibratePitchLocal = useCallback((pitch: PitchType, intensity: number) => {
    if (Platform.OS === 'web') return;
    try {
      const mul = intensity / 3;
      const scale = (n: number) => Math.max(50, Math.round(n * mul));
      Vibration.vibrate(PITCH_VIBRATION_PATTERNS[pitch].map(scale));
    } catch {}
  }, []);

  const vibrateLocationLocal = useCallback((location: LocationNumber, intensity: number) => {
    if (Platform.OS === 'web') return;
    try {
      const mul = intensity / 3;
      const scale = (n: number) => Math.max(50, Math.round(n * mul));
      Vibration.vibrate((LOCATION_VIBRATION_PATTERNS[location] ?? [120]).map(scale));
    } catch {}
  }, []);

  const sendBleCommand = useCallback(async (args: {
    pitch: PitchType;
    location: LocationNumber;
    intensity: number;
    mode: 'beep' | 'vibe' | 'both';
  }): Promise<boolean> => {
    if (!bleEnabled) return true;

    const device = bleDevice.current;
    if (!device || !isConnected) {
      log('sendBleCommand blocked: not connected');
      return false;
    }

    const payload = JSON.stringify({
      p: PITCH_CODE[args.pitch],
      l: args.location,
      s: 0,
      i: args.intensity,
      m: RECEIVER_MODE_CODE[args.mode] ?? 3,
    });

    const b64 = toBase64(payload);

    log('TX payload:', payload);
    log('TX to service/char:', SERVICE_UUID, CHAR_UUID);

    try {
      // iOS usually prefers WithoutResponse
      await device.writeCharacteristicWithoutResponseForService(SERVICE_UUID, CHAR_UUID, b64);
      log('writeWithoutResponse OK ');
      return true;
    } catch (e1: any) {
      log('writeWithoutResponse failed, trying withResponse…', e1?.message ?? e1);
      try {
        await device.writeCharacteristicWithResponseForService(SERVICE_UUID, CHAR_UUID, b64);
        log('writeWithResponse OK ');
        return true;
      } catch (e2: any) {
        log('writeWithResponse FAILED ', e2?.message ?? e2);
        await disconnectBle();
        return false;
      }
    }
  }, [bleEnabled, isConnected, disconnectBle]);

  const appendLog = useCallback((entry: SignalLogEntry) => {
    setLogs(prev => {
      const updated = [entry, ...prev];
      saveLogs(updated);
      return updated;
    });
  }, [saveLogs]);

  const sendPitch = useCallback(async () => {
    if (!selectedPitch) return false;

    try { if (Platform.OS !== 'web') await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy); } catch {}
    vibratePitchLocal(selectedPitch, settings.vibrationIntensity);

    const ok = await sendBleCommand({
      pitch: selectedPitch,
      location: 3,
      intensity: settings.vibrationIntensity,
      mode: 'beep',
    });

    appendLog({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: Date.now(),
      kind: 'PITCH',
      pitchType: selectedPitch,
      status: ok ? 'Sent' : 'Failed',
    });

    setLastSignal({ kind: 'PITCH', pitch: selectedPitch });
    if (settings.autoClearAfterSend) setTimeout(() => setSelectedPitch(null), 350);
    return ok;
  }, [selectedPitch, settings, vibratePitchLocal, sendBleCommand, appendLog]);

  const sendLocation = useCallback(async () => {
    if (!selectedLocation) return false;

    try { if (Platform.OS !== 'web') await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy); } catch {}
    vibrateLocationLocal(selectedLocation, settings.vibrationIntensity);

    const ok = await sendBleCommand({
      pitch: selectedPitch ?? 'FASTBALL',
      location: selectedLocation,
      intensity: settings.vibrationIntensity,
      mode: 'vibe',
    });

    const label = LOCATION_LABELS[selectedLocation.toString()] ?? `Loc ${selectedLocation}`;

    appendLog({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: Date.now(),
      kind: 'LOCATION',
      location: selectedLocation,
      status: ok ? 'Sent' : 'Failed',
    });

    setLastSignal({ kind: 'LOCATION', locationNum: selectedLocation, locationLabel: label });
    if (settings.autoClearAfterSend) setTimeout(() => setSelectedLocation(null), 350);
    return ok;
  }, [selectedLocation, selectedPitch, settings, vibrateLocationLocal, sendBleCommand, appendLog]);

  const clearLogs = useCallback(() => {
    setLogs([]);
    saveLogs([]);
  }, [saveLogs]);

  const resetSession = useCallback(() => {
    setSelectedPitch(null);
    setSelectedLocation(null);
    setLastSignal(null);
    setLogs([]);
    saveLogs([]);
  }, [saveLogs]);

  const value = useMemo<AppContextType>(() => ({
    selectedPitch,
    setSelectedPitch,
    selectedLocation,
    setSelectedLocation,
    isConnected,
    connectionStatus,
    settings,
    updateSettings,
    logs,
    clearLogs,
    resetSession,
    sendPitch,
    sendLocation,
    lastSignal,
    scanAndConnect,
    disconnectBle,
  }), [
    selectedPitch,
    selectedLocation,
    isConnected,
    connectionStatus,
    settings,
    updateSettings,
    logs,
    clearLogs,
    resetSession,
    sendPitch,
    sendLocation,
    lastSignal,
    scanAndConnect,
    disconnectBle,
  ]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}