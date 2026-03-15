import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Switch,
  Modal,
  Platform,
} from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { AppColors } from '@/constants/colors';
import { useApp } from '@/contexts/AppContext';

function SectionCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.sectionCard}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

function SettingRow({
  label,
  subtitle,
  children,
}: {
  label: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.settingRow}>
      <View style={styles.settingLabelContainer}>
        <Text style={styles.settingLabel}>{label}</Text>
        {subtitle ? <Text style={styles.settingSubtitle}>{subtitle}</Text> : null}
      </View>
      <View style={styles.settingValue}>{children}</View>
    </View>
  );
}

export default function SettingsScreen() {
  const router = useRouter();
  const {
    settings,
    updateSettings,
    clearLogs,
    resetSession,
    logs,
    connectionStatus,
    scanAndConnect,
  } = useApp();

  const [confirmModal, setConfirmModal] = useState<'clearLogs' | 'resetSession' | null>(null);

  const handleIntensityChange = useCallback(
    (val: number) => {
      updateSettings({ vibrationIntensity: val });
      try {
        if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      } catch {}
    },
    [updateSettings]
  );

  const confirmAction = useCallback(() => {
    if (confirmModal === 'clearLogs') clearLogs();
    if (confirmModal === 'resetSession') resetSession();
    setConfirmModal(null);
  }, [confirmModal, clearLogs, resetSession]);

  const bleConnected = connectionStatus === 'connected';
  const bleReconnecting = connectionStatus === 'reconnecting';
  const bleDisconnected = connectionStatus === 'disconnected';

  const onPressConnect = useCallback(() => {
    if (bleConnected || bleReconnecting) return;

    try {
      if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch {}

    scanAndConnect();
  }, [bleConnected, bleReconnecting, scanAndConnect]);

  const statusTitle = bleConnected
    ? 'ESP32 Connected'
    : bleReconnecting
      ? 'Scanning…'
      : 'Connect to ESP32';

  const statusSubtitle = bleConnected
    ? 'Transmitter board ready — receiver active'
    : bleReconnecting
      ? 'Scanning for "WildcatsPitcher"...'
      : 'Tap to scan for ESP32 transmitter';

  const statusIconColor = bleConnected ? AppColors.green : bleReconnecting ? AppColors.amber : AppColors.white;

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ headerShown: false }} />
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} activeOpacity={0.75}>
            <Ionicons name="chevron-back" size={22} color={AppColors.white} />
            <Text style={styles.backText}>Back</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>SETTINGS</Text>
          <View style={{ width: 80 }} />
        </View>

        <View style={styles.divider} />

        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* TEAM */}
          <SectionCard title="TEAM">
            <View style={styles.teamNameRow}>
              <Text style={styles.teamNameLabel}>{settings.teamName} BASEBALL</Text>
              <Text style={styles.teamNameSub}>Coach ↔ Catcher messaging (pitch + location)</Text>
            </View>
          </SectionCard>

          {/* RECEIVER DEVICE */}
          <SectionCard title="RECEIVER DEVICE">
            <View style={styles.receiverNote}>
              <Ionicons name="information-circle-outline" size={16} color={AppColors.amber} />
              <Text style={styles.receiverNoteText}>
                This system uses an ESP32 transmitter to trigger the receiver’s beeper/vibration.
                {'\n\n'}• SEND PITCH → BEEP channel only
                {'\n'}• SEND LOCATION → VIBE channel only
              </Text>
            </View>

            <SettingRow
              label="Signal Intensity"
              subtitle="Controls ESP32 GPIO pulse duration → receiver strength"
            >
              <View style={styles.intensityRow}>
                {[1, 2, 3, 4, 5].map((level) => (
                  <TouchableOpacity
                    key={level}
                    onPress={() => handleIntensityChange(level)}
                    style={styles.intensityBarWrap}
                    activeOpacity={0.75}
                  >
                    <View
                      style={[
                        styles.intensityBar,
                        {
                          height: 10 + level * 6,
                          backgroundColor:
                            level <= settings.vibrationIntensity ? AppColors.red : AppColors.grayDark,
                          opacity: level <= settings.vibrationIntensity ? 1 : 0.5,
                        },
                      ]}
                    />
                    {level === settings.vibrationIntensity && <View style={styles.intensityActiveDot} />}
                  </TouchableOpacity>
                ))}
                <Text style={styles.intensityLabel}>{settings.vibrationIntensity}/5</Text>
              </View>
            </SettingRow>
          </SectionCard>

          {/* MESSAGE BEHAVIOR */}
          <SectionCard title="MESSAGE BEHAVIOR">
            <SettingRow
              label="Auto Clear After Send"
              subtitle="Clears pitch or location selection after each send"
            >
              <Switch
                value={settings.autoClearAfterSend}
                onValueChange={(val: boolean) => updateSettings({ autoClearAfterSend: val })}
                trackColor={{ false: AppColors.grayDark, true: AppColors.green }}
                thumbColor={AppColors.white}
              />
            </SettingRow>

            <SettingRow
              label="Sound Toggle"
              subtitle="Reserved for future (currently no extra sound is played)"
            >
              <View style={styles.switchRow}>
                {settings.soundEnabled ? (
                  <Ionicons name="volume-high" size={16} color={AppColors.green} />
                ) : (
                  <Ionicons name="volume-mute" size={16} color={AppColors.grayDark} />
                )}
                <Switch
                  value={settings.soundEnabled}
                  onValueChange={(val: boolean) => updateSettings({ soundEnabled: val })}
                  trackColor={{ false: AppColors.grayDark, true: AppColors.green }}
                  thumbColor={AppColors.white}
                />
              </View>
            </SettingRow>

            <SettingRow
              label="Acknowledgement Confirm"
              subtitle="Reserved for future (ESP32 confirm callback not implemented yet)"
            >
              <Switch
                value={settings.sendConfirmAck}
                onValueChange={(val: boolean) => updateSettings({ sendConfirmAck: val })}
                trackColor={{ false: AppColors.grayDark, true: AppColors.green }}
                thumbColor={AppColors.white}
              />
            </SettingRow>
          </SectionCard>

          {/* BLE CONNECTION */}
          <SectionCard title="BLUETOOTH CONNECTION">
            <TouchableOpacity
              style={[styles.actionBtn, bleConnected && styles.actionBtnConnected]}
              onPress={onPressConnect}
              disabled={bleConnected || bleReconnecting}
              activeOpacity={0.75}
            >
              <Ionicons name="bluetooth" size={18} color={statusIconColor} />

              <View style={styles.actionBtnTextWrap}>
                <Text style={[styles.actionBtnText, bleConnected && { color: AppColors.green }]}>
                  {statusTitle}
                </Text>
                <Text style={styles.actionBtnSubtext}>{statusSubtitle}</Text>

                {bleDisconnected && (
                  <Text style={styles.actionBtnSubtextDim}>
                    If this never finds the ESP32, confirm BLE_ENABLED=true in AppContext.tsx and check UUIDs.
                  </Text>
                )}
              </View>

              {bleReconnecting && <Ionicons name="reload-outline" size={16} color={AppColors.amber} />}
              {bleConnected && <Ionicons name="checkmark-circle" size={18} color={AppColors.green} />}
            </TouchableOpacity>

            <View style={styles.bleHint}>
              <Ionicons name="code-slash-outline" size={13} color={AppColors.grayDark} />
              <Text style={styles.bleHintText}>
                ESP32 name: "WildcatsPitcher" · AppContext.tsx controls BLE_ENABLED + UUIDs
              </Text>
            </View>
          </SectionCard>

          {/* DATA */}
          <SectionCard title="DATA">
            <View style={styles.dataInfo}>
              <Ionicons name="checkmark-circle-outline" size={14} color={AppColors.grayMid} />
              <Text style={styles.dataInfoText}>{logs.length} signals logged this session</Text>
            </View>

            <TouchableOpacity
              style={styles.dangerBtn}
              onPress={() => setConfirmModal('clearLogs')}
              activeOpacity={0.8}
            >
              <Ionicons name="trash-outline" size={18} color={AppColors.red} />
              <Text style={styles.dangerBtnText}>Clear Signal Logs</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.dangerBtn, { marginTop: 10 }]}
              onPress={() => setConfirmModal('resetSession')}
              activeOpacity={0.8}
            >
              <Ionicons name="refresh" size={18} color={AppColors.red} />
              <Text style={styles.dangerBtnText}>Reset Session</Text>
            </TouchableOpacity>
          </SectionCard>

          <View style={styles.versionRow}>
            <Text style={styles.versionText}>Westview Pitch System · v3 · ESP32 BLE Edition</Text>
          </View>

          <View style={{ height: 40 }} />
        </ScrollView>
      </SafeAreaView>

      {/* Confirm Modal */}
      <Modal
        visible={confirmModal !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setConfirmModal(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              {confirmModal === 'clearLogs' ? 'Clear Signal Logs?' : 'Reset Session?'}
            </Text>

            <Text style={styles.modalDesc}>
              {confirmModal === 'clearLogs'
                ? 'This will permanently delete all signal history. This cannot be undone.'
                : 'This will clear pitch + location selections, delete signal logs, and clear last-sent status. This cannot be undone.'}
            </Text>

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setConfirmModal(null)}
                activeOpacity={0.85}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.modalConfirmBtn}
                onPress={confirmAction}
                activeOpacity={0.85}
              >
                <Text style={styles.modalConfirmText}>
                  {confirmModal === 'clearLogs' ? 'Clear' : 'Reset'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: AppColors.navy },
  safeArea: { flex: 1 },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    padding: 4,
    minWidth: 80,
  },
  backText: { fontSize: 16, fontWeight: '600', color: AppColors.white },
  headerTitle: { fontSize: 14, fontWeight: '900', color: AppColors.white, letterSpacing: 4 },
  divider: { height: 1, backgroundColor: AppColors.dividerStrong, marginHorizontal: 20 },

  scrollView: { flex: 1 },
  scrollContent: { padding: 20, gap: 16 },

  sectionCard: {
    backgroundColor: AppColors.navyLight,
    borderRadius: 18,
    padding: 20,
    borderWidth: 1,
    borderColor: AppColors.dividerStrong,
    gap: 4,
  },
  sectionTitle: {
    fontSize: 9,
    fontWeight: '700',
    color: AppColors.grayMid,
    letterSpacing: 2.5,
    marginBottom: 12,
  },

  teamNameRow: { paddingVertical: 10, alignItems: 'center', gap: 6 },
  teamNameLabel: { fontSize: 22, fontWeight: '900', color: AppColors.white, letterSpacing: 2 },
  teamNameSub: { fontSize: 11, color: AppColors.grayMid },

  receiverNote: {
    flexDirection: 'row',
    gap: 10,
    backgroundColor: 'rgba(245,158,11,0.08)',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(245,158,11,0.2)',
    marginBottom: 8,
    alignItems: 'flex-start',
  },
  receiverNoteText: { fontSize: 12, color: AppColors.grayLight, flex: 1, lineHeight: 18 },

  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: AppColors.divider,
    gap: 12,
  },
  settingLabelContainer: { flex: 1 },
  settingLabel: { fontSize: 14, fontWeight: '600', color: AppColors.white },
  settingSubtitle: { fontSize: 11, color: AppColors.grayMid, marginTop: 2 },
  settingValue: { alignItems: 'flex-end', flexShrink: 0 },

  intensityRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
  intensityBarWrap: {
    width: 22,
    alignItems: 'center',
    justifyContent: 'flex-end',
    height: 44,
    gap: 4,
  },
  intensityBar: { width: 14, borderRadius: 5 },
  intensityActiveDot: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: AppColors.red },
  intensityLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: AppColors.grayLight,
    marginLeft: 4,
    marginBottom: 2,
  },

  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },

  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: AppColors.navyMid,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: AppColors.dividerStrong,
  },
  actionBtnConnected: {
    borderColor: 'rgba(34,197,94,0.35)',
    backgroundColor: 'rgba(34,197,94,0.08)',
  },
  actionBtnTextWrap: { flex: 1 },
  actionBtnText: { fontSize: 14, fontWeight: '700', color: AppColors.white },
  actionBtnSubtext: { fontSize: 11, color: AppColors.grayMid, marginTop: 1 },
  actionBtnSubtextDim: { fontSize: 10, color: AppColors.grayDark, marginTop: 6, lineHeight: 14 },

  bleHint: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingTop: 10, paddingHorizontal: 4 },
  bleHintText: { fontSize: 10, color: AppColors.grayDark, flex: 1 },

  dataInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: AppColors.divider,
  },
  dataInfoText: { fontSize: 12, color: AppColors.grayMid },

  dangerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(200,16,46,0.08)',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: 'rgba(200,16,46,0.2)',
  },
  dangerBtnText: { fontSize: 14, fontWeight: '700', color: AppColors.red },

  versionRow: { alignItems: 'center', paddingVertical: 8 },
  versionText: { fontSize: 10, color: AppColors.grayDark, letterSpacing: 1 },

  modalOverlay: {
    flex: 1,
    backgroundColor: AppColors.overlay,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 40,
  },
  modalCard: {
    backgroundColor: AppColors.navyLight,
    borderRadius: 20,
    padding: 28,
    width: '100%',
    maxWidth: 380,
    borderWidth: 1,
    borderColor: AppColors.dividerStrong,
  },
  modalTitle: { fontSize: 20, fontWeight: '800', color: AppColors.white, marginBottom: 10 },
  modalDesc: { fontSize: 14, color: AppColors.grayLight, lineHeight: 21, marginBottom: 24 },
  modalActions: { flexDirection: 'row', gap: 12 },
  modalCancelBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: AppColors.navyMid,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: AppColors.dividerStrong,
  },
  modalCancelText: { fontSize: 15, fontWeight: '700', color: AppColors.white },
  modalConfirmBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: AppColors.red,
    alignItems: 'center',
  },
  modalConfirmText: { fontSize: 15, fontWeight: '700', color: AppColors.white },
});