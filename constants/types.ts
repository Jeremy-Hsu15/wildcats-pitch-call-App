export type PitchType = 'FASTBALL' | '2-SEAM' | 'CHANGEUP' | 'SLIDER' | 'CURVE' | 'OTHER';

export type LocationNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

export type SignalStatus = 'Sent' | 'Confirmed' | 'Failed';
export type SignalKind = 'PITCH' | 'LOCATION';

export type ReceiverMode = 'beep' | 'vibe' | 'both';

export interface SignalLogEntry {
  id: string;
  timestamp: number;
  kind: SignalKind;
  pitchType?: PitchType;
  location?: LocationNumber;
  status: SignalStatus;
}

export interface AppSettings {
  teamName: string;
  vibrationIntensity: number; 
  soundEnabled: boolean;
  autoClearAfterSend: boolean;
  sendConfirmAck: boolean;
  receiverMode: ReceiverMode;
}

export interface LastSignal {
  kind: SignalKind;
  pitch?: PitchType;
  locationNum?: LocationNumber;
  locationLabel?: string;
}

export const PITCH_TYPES: PitchType[] = [
  'FASTBALL',
  '2-SEAM',
  'CHANGEUP',
  'SLIDER',
  'CURVE',
  'OTHER',
];

export const LOCATION_LABELS: Record<string, string> = {
  '1': 'Up',
  '2': 'Upper',
  '3': 'Center',
  '4': 'Lower',
  '5': 'Down',
  '6': 'Left',
  '7': 'Right',
  '8': 'Off Plate Left',
  '9': 'Off Plate Right',
};

// Vibration patterns for pitch types 
export const PITCH_VIBRATION_PATTERNS: Record<PitchType, number[]> = {
  FASTBALL: [200],
  '2-SEAM': [200, 100, 200],
  CHANGEUP: [150, 80, 150, 80, 150],
  SLIDER: [300, 100, 100],
  CURVE: [100, 80, 100, 80, 300],
  OTHER: [400],
};

// Vibration patterns for locations
export const LOCATION_VIBRATION_PATTERNS: Record<number, number[]> = {
  1: [80],
  2: [80, 60, 80],
  3: [80, 60, 80, 60, 80],
  4: [80, 60, 80, 60, 80, 60, 80],
  5: [200, 100, 200],
  6: [80, 60, 80, 60, 80, 60, 80, 60, 80],
  7: [300],
  8: [300, 100, 300],
  9: [300, 100, 300, 100, 300],
};

export const DEFAULT_SETTINGS: AppSettings = {
  teamName: 'WESTVIEW',
  vibrationIntensity: 3,
  soundEnabled: false,
  autoClearAfterSend: false,
  sendConfirmAck: false,
  receiverMode: 'both',
};