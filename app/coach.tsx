import React, { useState, useRef, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Animated,
  Dimensions,
  Platform,
  Alert,
} from 'react-native';
import { useRouter, Stack } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';

import { AppColors } from '@/constants/colors';
import {
  PitchType,
  LocationNumber,
  PITCH_TYPES,
  LOCATION_LABELS,
  SignalLogEntry,
} from '@/constants/types';
import { useApp } from '@/contexts/AppContext';

const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get('window');
const DEVICE_MIN = Math.min(SCREEN_W, SCREEN_H);
const IS_TABLET = DEVICE_MIN >= 768;
const IS_BIG_TABLET = DEVICE_MIN >= 900;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

type SendKind = 'PITCH' | 'LOCATION';

/* ===================== GLOBAL LAYOUT ===================== */
const H_PADDING = 20;
const FULL_W = SCREEN_W - H_PADDING * 2;
const TARGET_W = FULL_W * (IS_BIG_TABLET ? 0.92 : IS_TABLET ? 0.86 : 1.0);
const CONTENT_W = clamp(TARGET_W, 340, IS_BIG_TABLET ? 980 : IS_TABLET ? 820 : 700);

// scale up with device size
const BASE_SCALE = CONTENT_W / (IS_TABLET ? 650 : 390);
const UI_SCALE = clamp(BASE_SCALE, 1.0, IS_BIG_TABLET ? 1.85 : IS_TABLET ? 1.55 : 1.25);

/* ===================== LOCATION COLORS ===================== */
const LOC_IDLE_FILL = AppColors.navyLight;
const LOC_IDLE_STROKE = AppColors.dividerStrong;
const LOC_IDLE_TEXT = AppColors.grayLight;

const LOC_ACTIVE_FILL = 'rgba(187, 184, 184, 0.98)';
const LOC_ACTIVE_STROKE = 'rgba(187, 184, 184, 0.98)';
const LOC_ACTIVE_TEXT = AppColors.white;

const locFill = (active: boolean) => (active ? LOC_ACTIVE_FILL : LOC_IDLE_FILL);
const locStroke = (active: boolean) => (active ? LOC_ACTIVE_STROKE : LOC_IDLE_STROKE);
const locText = (active: boolean) => (active ? LOC_ACTIVE_TEXT : LOC_IDLE_TEXT);

/* ===================== SEND FAILURE GUARD ===================== */
function useSendFailureGuard(params: {
  logs: SignalLogEntry[];
  connectionStatus: string;
}) {
  const { logs, connectionStatus } = params;

  const logsRef = useRef(logs);
  const statusRef = useRef(connectionStatus);

  const [failureNotes, setFailureNotes] = useState<Record<string, string>>({});
  const [syntheticFailures, setSyntheticFailures] = useState<SignalLogEntry[]>([]);
  const timersRef = useRef<Array<ReturnType<typeof setTimeout> | ReturnType<typeof setInterval>>>([]);

  useEffect(() => {
    logsRef.current = logs;
  }, [logs]);

  useEffect(() => {
    statusRef.current = connectionStatus;
  }, [connectionStatus]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((timer) => {
        clearTimeout(timer as ReturnType<typeof setTimeout>);
        clearInterval(timer as ReturnType<typeof setInterval>);
      });
      timersRef.current = [];
    };
  }, []);

  const rememberTimer = <T extends ReturnType<typeof setTimeout> | ReturnType<typeof setInterval>>(
    timer: T
  ) => {
    timersRef.current.push(timer);
    return timer;
  };

  const findClosestLog = useCallback((kind: SendKind, startedAt: number) => {
    const candidates = logsRef.current.filter(
      (entry) => entry.kind === kind && Math.abs(entry.timestamp - startedAt) <= 10000
    );

    if (!candidates.length) return null;

    return candidates.reduce((best, entry) => {
      const bestDelta = Math.abs(best.timestamp - startedAt);
      const entryDelta = Math.abs(entry.timestamp - startedAt);
      return entryDelta < bestDelta ? entry : best;
    });
  }, []);

  const attachOrCreateFailure = useCallback(
    (params: {
      kind: SendKind;
      startedAt: number;
      note: string;
      pitchType?: PitchType | null;
      location?: LocationNumber | null;
      attempt?: number;
    }) => {
      const {
        kind,
        startedAt,
        note,
        pitchType,
        location,
        attempt = 0,
      } = params;

      const match = findClosestLog(kind, startedAt);

      if (match) {
        setFailureNotes((prev) => {
          if (prev[match.id] === note) return prev;
          return { ...prev, [match.id]: note };
        });
        return;
      }

      if (attempt < 8) {
        const retry = rememberTimer(
          setTimeout(() => {
            attachOrCreateFailure({
              kind,
              startedAt,
              note,
              pitchType,
              location,
              attempt: attempt + 1,
            });
          }, 250)
        );
        return retry;
      }

      const syntheticId = `local-fail-${kind}-${startedAt}`;

      setFailureNotes((prev) => {
        if (prev[syntheticId] === note) return prev;
        return { ...prev, [syntheticId]: note };
      });

      setSyntheticFailures((prev) => {
        if (prev.some((entry) => entry.id === syntheticId)) return prev;

        const syntheticEntry = {
          id: syntheticId,
          kind,
          timestamp: startedAt + 5000,
          status: 'Failed',
          pitchType: pitchType ?? undefined,
          location: location ?? undefined,
        } as SignalLogEntry;

        return [syntheticEntry, ...prev].slice(0, 20);
      });
    },
    [findClosestLog]
  );

  const beginSendMonitor = useCallback(
    (params: {
      kind: SendKind;
      startedAt: number;
      pitchType?: PitchType | null;
      location?: LocationNumber | null;
    }) => {
      const { kind, startedAt, pitchType, location } = params;

      let finished = false;

      const failNote =
        'Connection failed during this send. Message may not have been delivered.';

      const triggerFailure = () => {
        if (finished) return;
        finished = true;

        clearInterval(poller);
        clearTimeout(finalCheck);

        attachOrCreateFailure({
          kind,
          startedAt,
          note: failNote,
          pitchType,
          location,
        });
      };

      const poller = rememberTimer(
        setInterval(() => {
          if (statusRef.current !== 'connected') {
            triggerFailure();
          }
        }, 250)
      );

      const finalCheck = rememberTimer(
        setTimeout(() => {
          clearInterval(poller);

          if (!finished && statusRef.current !== 'connected') {
            triggerFailure();
            return;
          }

          finished = true;
        }, 5000)
      );
    },
    [attachOrCreateFailure]
  );

  const markImmediateFailure = useCallback(
    (params: {
      kind: SendKind;
      startedAt: number;
      pitchType?: PitchType | null;
      location?: LocationNumber | null;
    }) => {
      attachOrCreateFailure({
        ...params,
        note: 'Message send failed because the connection dropped.',
      });
    },
    [attachOrCreateFailure]
  );

  return {
    failureNotes,
    syntheticFailures,
    beginSendMonitor,
    markImmediateFailure,
  };
}

/* ===================== 3-LANE LOCATION SELECTOR ===================== */
function LocationLaneSelector(props: {
  W: number;
  H: number;
  active: LocationNumber | null;
  onSelect: (loc: LocationNumber) => void;
  uiScale: number;
}) {
  const { W, H, active, onSelect, uiScale } = props;

  const lanes: { value: LocationNumber; label: string }[] = [
    { value: 6, label: 'LEFT' },
    { value: 3, label: 'CENTER' },
    { value: 7, label: 'RIGHT' },
  ];

  const padX = clamp(Math.round(4 * uiScale), 3, 10);
  const padY = clamp(Math.round(4 * uiScale), 3, 10);
  const gap = clamp(Math.round(6 * uiScale), 4, 12);

  const laneW = (W - padX * 2 - gap * 2) / 3;
  const laneH = H - padY * 2;
  const fontSize = clamp(Math.round(12 * uiScale), 11, 24);

  return (
    <View
      style={{
        width: W,
        height: H,
        paddingHorizontal: padX,
        paddingVertical: padY,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
      }}
    >
      {lanes.map((lane) => {
        const activeLane = active === lane.value;

        return (
          <TouchableOpacity
            key={lane.value}
            onPress={() => onSelect(lane.value)}
            activeOpacity={0.78}
            style={[
              styles.locBar,
              {
                width: laneW,
                height: laneH,
                backgroundColor: locFill(activeLane),
                borderColor: locStroke(activeLane),
              },
            ]}
          >
            <Text
              style={[
                styles.locBarText,
                {
                  color: locText(activeLane),
                  fontSize,
                },
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.72}
            >
              {lane.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

/* ===================== HEADER ===================== */
function HeaderBar() {
  const router = useRouter();
  const { connectionStatus, settings } = useApp();

  const statusColor =
    connectionStatus === 'connected'
      ? AppColors.green
      : connectionStatus === 'reconnecting'
        ? AppColors.amber
        : AppColors.red;

  const statusLabel =
    connectionStatus === 'connected'
      ? 'BLE'
      : connectionStatus === 'reconnecting'
        ? 'REC...'
        : 'OFF';

  return (
    <View style={[styles.headerRow, { width: CONTENT_W }]}>
      <View style={styles.headerSide} />
      <View style={styles.headerCenter}>
        <Text style={styles.headerTitle} numberOfLines={1} adjustsFontSizeToFit>
          {settings.teamName}
        </Text>
        <Text style={styles.headerSubtitle}>BASEBALL</Text>
      </View>

      <View style={styles.headerSideRight}>
        <View style={styles.rightCluster}>
          <View style={styles.connectionRow}>
            <View style={[styles.connectionDot, { backgroundColor: statusColor }]} />
            <Text style={[styles.connectionText, { color: statusColor }]}>{statusLabel}</Text>
          </View>

          <TouchableOpacity
            style={styles.settingsBtn}
            onPress={() => router.push('/settings')}
            activeOpacity={0.75}
          >
            <Ionicons
              name="settings-outline"
              size={22}
              color={AppColors.grayLight}
            />
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

/* ===================== PITCH TYPE ===================== */
function PitchTypeSection() {
  const { selectedPitch, setSelectedPitch } = useApp();

  const handleSelect = useCallback(
    async (pitch: PitchType) => {
      setSelectedPitch(selectedPitch === pitch ? null : pitch);
      if (Platform.OS !== 'web') {
        try {
          await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        } catch {}
      }
    },
    [selectedPitch, setSelectedPitch]
  );

  const pillWidth = (CONTENT_W - 24) / 3;
  const pillH = clamp(Math.round(46 * UI_SCALE), 46, 110);
  const pitchFont = clamp(Math.round(13 * UI_SCALE), 13, 28);

  return (
    <View style={[styles.section, { width: CONTENT_W }]}>
      <Text style={styles.sectionLabel}>PITCH TYPE</Text>
      <View style={styles.pitchGrid}>
        {PITCH_TYPES.map((pitch) => {
          const isActive = selectedPitch === pitch;
          return (
            <TouchableOpacity
              key={pitch}
              onPress={() => handleSelect(pitch)}
              style={[
                styles.pitchPill,
                { width: pillWidth, height: pillH },
                isActive && styles.pitchPillActive,
              ]}
              activeOpacity={0.75}
            >
              <Text
                style={[
                  styles.pitchPillText,
                  { fontSize: pitchFont },
                  isActive && styles.pitchPillTextActive,
                ]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
              >
                {pitch}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

/* ===================== SEND PITCH ===================== */
function SendPitchButton(props: {
  onGuardedSendPitch: (pitch: PitchType | null) => Promise<void>;
}) {
  const { onGuardedSendPitch } = props;
  const { selectedPitch, isConnected } = useApp();
  const scale = useRef(new Animated.Value(1)).current;
  const [sending, setSending] = useState(false);

  const canSend = !!selectedPitch && isConnected && !sending;

  const pulse = () => {
    Animated.sequence([
      Animated.timing(scale, { toValue: 0.98, duration: 80, useNativeDriver: true }),
      Animated.timing(scale, { toValue: 1.0, duration: 110, useNativeDriver: true }),
    ]).start();
  };

  const handleSend = async () => {
    if (!canSend) return;
    setSending(true);
    pulse();

    try {
      await onGuardedSendPitch(selectedPitch);
    } finally {
      setTimeout(() => setSending(false), 260);
    }
  };

  const h = clamp(Math.round(56 * UI_SCALE), 56, 120);
  const font = clamp(Math.round(16 * UI_SCALE), 16, 34);

  return (
    <View style={[styles.section, { width: CONTENT_W, marginBottom: 10 }]}>
      <Animated.View style={{ transform: [{ scale }], width: '100%' }}>
        <TouchableOpacity disabled={!canSend} onPress={handleSend} activeOpacity={0.85}>
          <View
            style={[
              styles.sendButton,
              {
                height: h,
                backgroundColor: canSend ? AppColors.red : AppColors.grayDark,
              },
            ]}
          >
            <MaterialIcons
              name="sports-baseball"
              size={Math.round(20 * UI_SCALE)}
              color={AppColors.white}
            />
            <Text style={[styles.sendText, { fontSize: font }]}>
              {sending ? 'SENDING...' : 'SEND PITCH'}
            </Text>
          </View>
        </TouchableOpacity>
      </Animated.View>
    </View>
  );
}

/* ===================== LOCATION BLOCK ===================== */
function LocationBlock(props: {
  onGuardedSendLocation: (location: LocationNumber | null) => Promise<void>;
}) {
  const { onGuardedSendLocation } = props;
  const { selectedLocation, setSelectedLocation, isConnected } = useApp();

  const handleSelect = useCallback(
    async (loc: LocationNumber) => {
      setSelectedLocation(selectedLocation === loc ? null : loc);
      if (Platform.OS !== 'web') {
        try {
          await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        } catch {}
      }
    },
    [selectedLocation, setSelectedLocation]
  );

  const isActive = (n: LocationNumber) => selectedLocation === n;

  const GAP_X = Math.round(8 * UI_SCALE);
  const GAP_Y = Math.round(8 * UI_SCALE);

  const availableW = CONTENT_W;
  const chunkPad = Math.round(6 * UI_SCALE);
  const rowW = availableW - chunkPad * 2;

  const offW = clamp(
    Math.round((IS_BIG_TABLET ? 72 : IS_TABLET ? 64 : 58) * UI_SCALE),
    54,
    210
  );
  const innerW = rowW - offW * 2 - GAP_X * 2;

  const barH = clamp(Math.round(62 * UI_SCALE), 52, 150);

  const ringW = innerW;
  const maxRingH = Math.round((IS_BIG_TABLET ? 0.56 : 0.50) * SCREEN_H);
  const ringH = clamp(
    Math.round(ringW * 0.86),
    Math.round(260 * UI_SCALE),
    maxRingH
  );

  const totalH = barH + GAP_Y + ringH + GAP_Y + barH;

  // SEND LOCATION
  const scale = useRef(new Animated.Value(1)).current;
  const [sending, setSending] = useState(false);
  const canSend = !!selectedLocation && isConnected && !sending;

  const pulse = () => {
    Animated.sequence([
      Animated.timing(scale, { toValue: 0.98, duration: 80, useNativeDriver: true }),
      Animated.timing(scale, { toValue: 1.0, duration: 110, useNativeDriver: true }),
    ]).start();
  };

  const handleSend = async () => {
    if (!canSend) return;
    setSending(true);
    pulse();

    try {
      await onGuardedSendLocation(selectedLocation);
    } finally {
      setTimeout(() => setSending(false), 260);
    }
  };

  const sendH = clamp(Math.round(62 * UI_SCALE), 56, 120);
  const sendFont = clamp(Math.round(16 * UI_SCALE), 16, 34);

  return (
    <View style={[styles.section, { width: CONTENT_W }]}>
      <Text style={styles.sectionLabel}>LOCATION</Text>

      <View
        style={[
          styles.locationChunk,
          { width: availableW, padding: chunkPad, overflow: 'hidden' },
        ]}
      >
        <View style={[styles.locRow, { width: rowW, height: totalH }]}>
          {/* OFF PLATE LEFT */}
          <TouchableOpacity
            onPress={() => handleSelect(8)}
            activeOpacity={0.78}
            style={[
              styles.offPlatePill,
              {
                width: offW,
                height: totalH,
                backgroundColor: locFill(isActive(8)),
                borderColor: locStroke(isActive(8)),
              },
            ]}
          >
            <Text
              style={[
                styles.offPlateText,
                { color: locText(isActive(8)), fontSize: Math.round(9 * UI_SCALE) },
              ]}
              adjustsFontSizeToFit
              numberOfLines={3}
            >
              {'LEFT\nOFF\nPLATE'}
            </Text>
          </TouchableOpacity>

          <View style={{ width: GAP_X }} />

          {/* INNER */}
          <View style={{ width: innerW, height: totalH }}>
            {/* UP */}
            <TouchableOpacity
              onPress={() => handleSelect(1)}
              activeOpacity={0.78}
              style={[
                styles.locBar,
                {
                  height: barH,
                  backgroundColor: locFill(isActive(1)),
                  borderColor: locStroke(isActive(1)),
                },
              ]}
            >
              <Text
                style={[
                  styles.locBarText,
                  {
                    color: locText(isActive(1)),
                    fontSize: Math.round(12 * UI_SCALE),
                  },
                ]}
              >
                UP
              </Text>
            </TouchableOpacity>

            <View style={{ height: GAP_Y }} />

            {/* 3-LANE LOCATION */}
            <View
              style={{
                width: ringW,
                height: ringH,
                backgroundColor: AppColors.navy,
                borderRadius: Math.round(16 * UI_SCALE),
                overflow: 'hidden',
              }}
            >
              <LocationLaneSelector
                W={ringW}
                H={ringH}
                active={selectedLocation}
                onSelect={(loc) => handleSelect(loc)}
                uiScale={UI_SCALE}
              />
            </View>

            <View style={{ height: GAP_Y }} />

            {/* DOWN */}
            <TouchableOpacity
              onPress={() => handleSelect(5)}
              activeOpacity={0.78}
              style={[
                styles.locBar,
                {
                  height: barH,
                  backgroundColor: locFill(isActive(5)),
                  borderColor: locStroke(isActive(5)),
                },
              ]}
            >
              <Text
                style={[
                  styles.locBarText,
                  {
                    color: locText(isActive(5)),
                    fontSize: Math.round(12 * UI_SCALE),
                  },
                ]}
              >
                DOWN
              </Text>
            </TouchableOpacity>
          </View>

          <View style={{ width: GAP_X }} />

          {/* OFF PLATE RIGHT */}
          <TouchableOpacity
            onPress={() => handleSelect(9)}
            activeOpacity={0.78}
            style={[
              styles.offPlatePill,
              {
                width: offW,
                height: totalH,
                backgroundColor: locFill(isActive(9)),
                borderColor: locStroke(isActive(9)),
              },
            ]}
          >
            <Text
              style={[
                styles.offPlateText,
                { color: locText(isActive(9)), fontSize: Math.round(9 * UI_SCALE) },
              ]}
              adjustsFontSizeToFit
              numberOfLines={3}
            >
              {'RIGHT\nOFF\nPLATE'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* SEND LOCATION */}
        <Animated.View
          style={{
            transform: [{ scale }],
            width: '100%',
            marginTop: Math.round(10 * UI_SCALE),
          }}
        >
          <TouchableOpacity disabled={!canSend} onPress={handleSend} activeOpacity={0.85}>
            <View
              style={[
                styles.sendButton,
                {
                  height: sendH,
                  backgroundColor: canSend
                    ? LOC_ACTIVE_STROKE
                    : AppColors.grayDark,
                },
              ]}
            >
              <MaterialIcons
                name="my-location"
                size={Math.round(20 * UI_SCALE)}
                color={AppColors.white}
              />
              <Text style={[styles.sendText, { fontSize: sendFont }]}>
                {sending ? 'SENDING...' : 'SEND LOCATION'}
              </Text>
            </View>
          </TouchableOpacity>
        </Animated.View>
      </View>
    </View>
  );
}

/* ===================== LOG ===================== */
function SignalLog(props: {
  failureNotes: Record<string, string>;
  syntheticFailures: SignalLogEntry[];
}) {
  const { failureNotes, syntheticFailures } = props;
  const { logs, clearLogs } = useApp();
  const [expanded, setExpanded] = useState(false);

  const confirmClear = useCallback(() => {
    Alert.alert(
      'Clear Signal Log?',
      'This will delete all signal history. Cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Clear', style: 'destructive', onPress: () => clearLogs() },
      ]
    );
  }, [clearLogs]);

  const formatTime = useCallback((ts: number) => {
    const d = new Date(ts);
    const h = d.getHours() % 12 || 12;
    const m = d.getMinutes().toString().padStart(2, '0');
    const s = d.getSeconds().toString().padStart(2, '0');
    const ampm = d.getHours() >= 12 ? 'PM' : 'AM';
    return `${h}:${m}:${s} ${ampm}`;
  }, []);

  const displayLogs = [...syntheticFailures, ...logs].slice(0, 50);

  return (
    <View style={[styles.logSection, { width: CONTENT_W }]}>
      <TouchableOpacity
        onPress={() => setExpanded(!expanded)}
        style={styles.logHeader}
        activeOpacity={0.7}
      >
        <View style={styles.logHeaderLeft}>
          <Text style={styles.logHeaderText}>SIGNAL LOG</Text>
          <View style={styles.logBadge}>
            <Text style={styles.logBadgeText}>{displayLogs.length}</Text>
          </View>
        </View>

        <View style={styles.logHeaderRight}>
          <TouchableOpacity
            onPress={confirmClear}
            style={styles.logClearBtn}
            activeOpacity={0.8}
          >
            <Ionicons name="trash-outline" size={15} color={AppColors.red} />
            <Text style={styles.logClearText}>CLEAR</Text>
          </TouchableOpacity>
          <Ionicons
            name={expanded ? 'chevron-up' : 'chevron-down'}
            size={18}
            color={AppColors.grayLight}
          />
        </View>
      </TouchableOpacity>

      {expanded && (
        <View style={styles.logList}>
          {displayLogs.length === 0 ? (
            <Text style={styles.logEmpty}>No signals sent this session</Text>
          ) : (
            displayLogs.map((entry: SignalLogEntry) => {
              const kindLabel = entry.kind === 'PITCH' ? 'PITCH' : 'LOCATION';
              const detail =
                entry.kind === 'PITCH'
                  ? entry.pitchType ?? '—'
                  : entry.location
                    ? LOCATION_LABELS[entry.location.toString()] ?? `Loc ${entry.location}`
                    : '—';

              const subtitle =
                failureNotes[entry.id] ??
                (entry.status === 'Failed' ? 'Message send failed.' : '');

              return (
                <View
                  key={entry.id}
                  style={[
                    styles.logEntry,
                    (entry.status === 'Failed' || !!failureNotes[entry.id]) &&
                      styles.logEntryFailed,
                  ]}
                >
                  <View style={styles.logEntryLeft}>
                    <Text style={styles.logTime}>{formatTime(entry.timestamp)}</Text>
                    <Text style={styles.logKind}>{kindLabel}</Text>
                  </View>

                  <View style={styles.logEntryCenter}>
                    <Text style={styles.logDetail}>{detail}</Text>
                    {!!subtitle && <Text style={styles.logSubdetail}>{subtitle}</Text>}
                  </View>
                </View>
              );
            })
          )}
        </View>
      )}
    </View>
  );
}

/* ===================== SCREEN ===================== */
export default function CoachScreen() {
  const { logs, connectionStatus, sendPitch, sendLocation } = useApp();

  const {
    failureNotes,
    syntheticFailures,
    beginSendMonitor,
    markImmediateFailure,
  } = useSendFailureGuard({
    logs,
    connectionStatus,
  });

  const guardedSendPitch = useCallback(
    async (pitch: PitchType | null) => {
      const startedAt = Date.now();

      try {
        await sendPitch();
        beginSendMonitor({
          kind: 'PITCH',
          startedAt,
          pitchType: pitch,
        });
      } catch {
        markImmediateFailure({
          kind: 'PITCH',
          startedAt,
          pitchType: pitch,
        });
      }
    },
    [sendPitch, beginSendMonitor, markImmediateFailure]
  );

  const guardedSendLocation = useCallback(
    async (location: LocationNumber | null) => {
      const startedAt = Date.now();

      try {
        await sendLocation();
        beginSendMonitor({
          kind: 'LOCATION',
          startedAt,
          location,
        });
      } catch {
        markImmediateFailure({
          kind: 'LOCATION',
          startedAt,
          location,
        });
      }
    },
    [sendLocation, beginSendMonitor, markImmediateFailure]
  );

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ headerShown: false }} />
      <SafeAreaView style={{ flex: 1 }}>
        <View style={styles.topRow}>
          <HeaderBar />
        </View>

        <View style={[styles.divider, { width: CONTENT_W }]} />

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <PitchTypeSection />
          <SendPitchButton onGuardedSendPitch={guardedSendPitch} />
          <LocationBlock onGuardedSendLocation={guardedSendLocation} />
          <SignalLog
            failureNotes={failureNotes}
            syntheticFailures={syntheticFailures}
          />
          <View style={{ height: 30 }} />
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

/* ===================== STYLES ===================== */
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: AppColors.navy },

  topRow: { paddingHorizontal: H_PADDING, paddingVertical: 12, alignItems: 'center' },
  divider: { height: 1, backgroundColor: AppColors.dividerStrong, alignSelf: 'center' },
  scrollContent: {
    paddingHorizontal: H_PADDING,
    paddingTop: 12,
    paddingBottom: 20,
    alignItems: 'center',
  },

  headerRow: { flexDirection: 'row', alignItems: 'center' },
  headerSide: { width: 110, alignItems: 'flex-start' },
  headerSideRight: { width: 130, alignItems: 'flex-end' },
  headerCenter: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 25, fontWeight: '900', color: AppColors.white, letterSpacing: 3 },
  headerSubtitle: { fontSize: 11, color: AppColors.red, letterSpacing: 4 },

  rightCluster: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  connectionRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 3 },
  connectionDot: { width: 6, height: 6, borderRadius: 3 },
  connectionText: { fontSize: 9, letterSpacing: 1 },
  settingsBtn: { padding: 10, borderRadius: 12, backgroundColor: AppColors.navyLight },

  section: { marginBottom: 10 },
  sectionLabel: { fontSize: 10, color: AppColors.gray, letterSpacing: 2, marginBottom: 8 },

  pitchGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  pitchPill: {
    borderRadius: 14,
    backgroundColor: AppColors.navyLight,
    borderWidth: 1.5,
    borderColor: AppColors.dividerStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pitchPillActive: { backgroundColor: AppColors.red, borderColor: AppColors.red },
  pitchPillText: { fontWeight: '800', color: AppColors.grayLight },
  pitchPillTextActive: { color: AppColors.white },

  locationChunk: {
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.03)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },

  locRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },

  locBar: {
    width: '100%',
    borderRadius: 18,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  locBarText: { fontWeight: '900', letterSpacing: 2 },

  offPlatePill: {
    borderRadius: 18,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  offPlateText: {
    fontWeight: '900',
    letterSpacing: 0.4,
    textAlign: 'center',
    lineHeight: 12,
  },

  ringLabel: { fontWeight: '900', letterSpacing: 1.2 },

  sendButton: {
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 12,
  },
  sendText: { fontWeight: '900', color: AppColors.white, letterSpacing: 3 },

  logSection: {
    backgroundColor: AppColors.navyLight,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: AppColors.dividerStrong,
    overflow: 'hidden',
  },
  logHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  logHeaderLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logHeaderRight: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  logHeaderText: { fontSize: 10, fontWeight: '700', color: AppColors.gray, letterSpacing: 2.5 },
  logBadge: {
    backgroundColor: AppColors.navyMid,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: AppColors.divider,
  },
  logBadgeText: { fontSize: 11, fontWeight: '700', color: AppColors.grayLight },
  logClearBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(200,16,46,0.10)',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: 'rgba(200,16,46,0.25)',
  },
  logClearText: { fontSize: 9, fontWeight: '800', color: AppColors.red, letterSpacing: 1 },

  logList: { maxHeight: 260, paddingHorizontal: 12, paddingBottom: 12 },
  logEmpty: { fontSize: 13, color: AppColors.grayMid, textAlign: 'center', paddingVertical: 18 },

  logEntry: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderTopWidth: 1,
    borderTopColor: AppColors.divider,
    gap: 8,
  },
  logEntryFailed: {
    backgroundColor: 'rgba(200,16,46,0.07)',
    borderRadius: 8,
    marginVertical: 2,
  },

  logEntryLeft: { minWidth: 92, gap: 4 },
  logEntryCenter: { flex: 1 },

  logTime: { fontSize: 10, fontWeight: '600', color: AppColors.grayMid },
  logKind: { fontSize: 9, fontWeight: '900', color: AppColors.grayDark, letterSpacing: 1.5 },
  logDetail: { fontSize: 14, fontWeight: '900', color: AppColors.white, letterSpacing: 0.5 },
  logSubdetail: {
    marginTop: 4,
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '600',
    color: AppColors.red,
  },
});