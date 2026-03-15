// Updated to display last message as PITCH or LOCATION

import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated, Dimensions } from 'react-native';
import { Stack } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { AppColors } from '@/constants/colors';
import { useApp } from '@/contexts/AppContext';
import { LOCATION_LABELS } from '@/constants/types';

const { width: W } = Dimensions.get('window');
const IS_TABLET = W >= 768;

function PulseRing({ size, delay, color }: { size: number; delay: number; color: string }) {
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(anim, { toValue: 1, duration: 2200, useNativeDriver: true }),
        Animated.timing(anim, { toValue: 0, duration: 0, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [anim, delay]);

  const scale = anim.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1.7] });
  const opacity = anim.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0.5, 0.15, 0] });

  return (
    <Animated.View
      style={{
        position: 'absolute',
        width: size,
        height: size,
        borderRadius: size / 2,
        borderWidth: 1.5,
        borderColor: color,
        transform: [{ scale }],
        opacity,
      }}
    />
  );
}

export default function ReceiverStatusScreen() {
  const { lastSignal, isConnected, connectionStatus } = useApp();

  const cardOpacity = useRef(new Animated.Value(0)).current;
  const cardScale = useRef(new Animated.Value(0.88)).current;

  useEffect(() => {
    if (lastSignal) {
      cardOpacity.setValue(0);
      cardScale.setValue(0.88);

      Animated.parallel([
        Animated.timing(cardOpacity, { toValue: 1, duration: 200, useNativeDriver: true }),
        Animated.spring(cardScale, { toValue: 1, speed: 20, bounciness: 5, useNativeDriver: true }),
      ]).start();
    }
  }, [lastSignal, cardOpacity, cardScale]);

  const statusColor =
    connectionStatus === 'connected' ? AppColors.green :
    connectionStatus === 'reconnecting' ? AppColors.amber :
    AppColors.red;

  const locationDisplay = lastSignal?.locationNum
    ? LOCATION_LABELS[lastSignal.locationNum.toString()] ?? `Loc ${lastSignal.locationNum}`
    : null;

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ headerShown: false }} />
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.statusBar}>
          <View style={styles.statusLeft}>
            <View style={[styles.bleDot, { backgroundColor: statusColor }]} />
            <Ionicons name="bluetooth" size={13} color={statusColor} />
            <Text style={[styles.statusText, { color: statusColor }]}>
              {connectionStatus === 'connected' ? 'ESP32 CONNECTED'
                : connectionStatus === 'reconnecting' ? 'SCANNING...'
                : 'DISCONNECTED'}
            </Text>
          </View>
          <View style={styles.statusRight}>
            {/* @ts-ignore */}
            <MaterialCommunityIcons name="dog-side" size={18} color={AppColors.grayDark} />
            <Text style={styles.deviceTypeText}>RECEIVER ACTIVE</Text>
          </View>
        </View>

        <View style={styles.center}>
          {lastSignal ? (
            <Animated.View style={[styles.signalCard, { opacity: cardOpacity, transform: [{ scale: cardScale }] }]}>
              <View style={styles.sentBadge}>
                <Ionicons name="checkmark-circle" size={14} color={AppColors.green} />
                <Text style={styles.sentBadgeText}>LAST MESSAGE SENT</Text>
              </View>

              <Text style={styles.kindText}>{lastSignal.kind}</Text>

              {lastSignal.kind === 'PITCH' ? (
                <Text style={styles.mainText}>{lastSignal.pitch}</Text>
              ) : (
                <Text style={styles.mainText}>{locationDisplay}</Text>
              )}

              <View style={styles.receiverInfo}>
                <View style={styles.receiverRow}>
                  <Ionicons name="radio-outline" size={15} color={AppColors.grayMid} />
                  <Text style={styles.receiverInfoText}>ESP32 → GPIO pulse → transmitter button → receiver</Text>
                </View>
                <View style={styles.receiverRow}>
                  <Ionicons name="pulse-outline" size={15} color={AppColors.amber} />
                  <Text style={styles.receiverInfoText}>
                    {lastSignal.kind === 'PITCH' ? 'Pitch: BEEP pattern' : 'Location: VIBE pulses'}
                  </Text>
                </View>
              </View>
            </Animated.View>
          ) : (
            <View style={styles.waitingContainer}>
              <PulseRing size={210} delay={0} color={AppColors.grayDark} />
              <PulseRing size={210} delay={750} color={AppColors.grayDark} />
              <PulseRing size={210} delay={1500} color={AppColors.grayDark} />
              <View style={styles.waitingInner}>
                <Ionicons name="radio-outline" size={38} color="rgba(255,255,255,0.15)" style={{ marginBottom: 12 }} />
                <Text style={styles.waitingTitle}>AWAITING</Text>
                <Text style={styles.waitingTitle}>MESSAGE</Text>
                <Text style={styles.waitingSubtext}>Select a pitch or location and tap send</Text>
              </View>
            </View>
          )}
        </View>

        <View style={styles.bottomBar}>
          <View style={styles.bottomDotRow}>
            <View style={[styles.bottomDot, { backgroundColor: statusColor }]} />
          </View>
          <Text style={styles.bottomLabel}>RECEIVER STATUS MONITOR</Text>
          <Text style={styles.bottomSub}>
            {isConnected ? 'ESP32 transmitter ready — receiver active' : 'Connect ESP32 transmitter to send messages'}
          </Text>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: AppColors.black },
  safeArea: { flex: 1 },

  statusBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.07)',
  },
  statusLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  statusRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  bleDot: { width: 7, height: 7, borderRadius: 4 },
  statusText: { fontSize: 10, fontWeight: '800', letterSpacing: 2 },
  deviceTypeText: { fontSize: 10, fontWeight: '800', color: AppColors.grayDark, letterSpacing: 1.5 },

  center: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 22, paddingBottom: 20 },

  signalCard: {
    width: '100%',
    maxWidth: IS_TABLET ? 560 : 430,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    padding: 22,
  },

  sentBadge: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  sentBadgeText: { fontSize: 10, fontWeight: '900', color: AppColors.grayLight, letterSpacing: 2 },

  kindText: { fontSize: 12, fontWeight: '900', color: AppColors.grayMid, letterSpacing: 3, marginBottom: 12 },
  mainText: { fontSize: IS_TABLET ? 40 : 34, fontWeight: '900', color: AppColors.white, letterSpacing: 2, marginBottom: 18 },

  receiverInfo: { marginTop: 6, paddingTop: 14, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.08)', gap: 10 },
  receiverRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  receiverInfoText: { fontSize: 12, color: AppColors.grayLight, lineHeight: 18 },

  waitingContainer: { width: 260, height: 260, alignItems: 'center', justifyContent: 'center' },
  waitingInner: {
    width: 170,
    height: 170,
    borderRadius: 85,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  waitingTitle: { fontSize: 18, fontWeight: '900', color: AppColors.white, letterSpacing: 4, lineHeight: 22 },
  waitingSubtext: { marginTop: 10, fontSize: 11, color: AppColors.grayMid, textAlign: 'center', lineHeight: 16 },

  bottomBar: { paddingHorizontal: 24, paddingBottom: 18, paddingTop: 10, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.07)' },
  bottomDotRow: { flexDirection: 'row', justifyContent: 'center', marginBottom: 10 },
  bottomDot: { width: 34, height: 4, borderRadius: 2 },
  bottomLabel: { textAlign: 'center', fontSize: 10, fontWeight: '900', color: AppColors.grayMid, letterSpacing: 3 },
  bottomSub: { textAlign: 'center', fontSize: 12, color: AppColors.grayLight, marginTop: 8, lineHeight: 18 },
});