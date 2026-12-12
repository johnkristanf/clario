import AsyncStorage from '@react-native-async-storage/async-storage';
import { EXERCISES } from '@/constants/exercises';
import { ExerciseType } from '@/types/topics';

export interface ExerciseTiming {
  prepSeconds: number;
  speakingSeconds: number;
}

export type ExerciseTimingsMap = Record<ExerciseType, ExerciseTiming>;

export const MIN_PREP_SECONDS = 0;
export const MAX_PREP_SECONDS = 600;
export const MIN_SPEAKING_SECONDS = 10;
export const MAX_SPEAKING_SECONDS = 1800;

const TIMINGS_STORAGE_KEY = '@clario/exercise_timings_v1';
const SELF_VIDEO_STORAGE_KEY = '@clario/self_video_enabled_v1';

export type SelfVideoExerciseType = 'timed_speaking' | 'speech_enhancer';
export type SelfVideoSettingsMap = Record<SelfVideoExerciseType, boolean>;

export function supportsSelfVideo(type?: ExerciseType | string | null): type is SelfVideoExerciseType {
  return type === 'timed_speaking' || type === 'speech_enhancer';
}

export function getDefaultSelfVideoSettings(): SelfVideoSettingsMap {
  return {
    timed_speaking: false,
    speech_enhancer: false,
  };
}

export async function getSelfVideoSettings(): Promise<SelfVideoSettingsMap> {
  const defaults = getDefaultSelfVideoSettings();
  try {
    const raw = await AsyncStorage.getItem(SELF_VIDEO_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<Record<SelfVideoExerciseType, unknown>>;
    return {
      timed_speaking: parsed?.timed_speaking === true,
      speech_enhancer: parsed?.speech_enhancer === true,
    };
  } catch {
    return defaults;
  }
}

export async function setExerciseSelfVideo(
  type: SelfVideoExerciseType,
  enabled: boolean
): Promise<SelfVideoSettingsMap> {
  const current = await getSelfVideoSettings();
  const next: SelfVideoSettingsMap = { ...current, [type]: enabled };
  try {
    await AsyncStorage.setItem(SELF_VIDEO_STORAGE_KEY, JSON.stringify(next));
  } catch (err) {
    console.warn('Failed to save self-video setting:', err);
  }
  return next;
}

export function getDefaultExerciseTimings(): ExerciseTimingsMap {
  return EXERCISES.reduce((acc, ex) => {
    acc[ex.id] = {
      prepSeconds: ex.prepSeconds,
      speakingSeconds: ex.speakingSeconds,
    };
    return acc;
  }, {} as ExerciseTimingsMap);
}

export function clampTiming(timing: Partial<ExerciseTiming>, fallback: ExerciseTiming): ExerciseTiming {
  const prepRaw = typeof timing.prepSeconds === 'number' && Number.isFinite(timing.prepSeconds)
    ? Math.round(timing.prepSeconds)
    : fallback.prepSeconds;
  const speakRaw = typeof timing.speakingSeconds === 'number' && Number.isFinite(timing.speakingSeconds)
    ? Math.round(timing.speakingSeconds)
    : fallback.speakingSeconds;

  return {
    prepSeconds: Math.min(MAX_PREP_SECONDS, Math.max(MIN_PREP_SECONDS, prepRaw)),
    speakingSeconds: Math.min(MAX_SPEAKING_SECONDS, Math.max(MIN_SPEAKING_SECONDS, speakRaw)),
  };
}

export async function getExerciseTimings(): Promise<ExerciseTimingsMap> {
  const defaults = getDefaultExerciseTimings();
  try {
    const raw = await AsyncStorage.getItem(TIMINGS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<Record<ExerciseType, Partial<ExerciseTiming>>>;
    return EXERCISES.reduce((acc, ex) => {
      acc[ex.id] = clampTiming(parsed?.[ex.id] ?? {}, defaults[ex.id]);
      return acc;
    }, {} as ExerciseTimingsMap);
  } catch {
    return defaults;
  }
}

export async function saveExerciseTimings(timings: ExerciseTimingsMap): Promise<ExerciseTimingsMap> {
  const defaults = getDefaultExerciseTimings();
  const sanitized = EXERCISES.reduce((acc, ex) => {
    acc[ex.id] = clampTiming(timings[ex.id] ?? {}, defaults[ex.id]);
    return acc;
  }, {} as ExerciseTimingsMap);

  try {
    await AsyncStorage.setItem(TIMINGS_STORAGE_KEY, JSON.stringify(sanitized));
  } catch (err) {
    console.warn('Failed to save exercise timings:', err);
  }
  return sanitized;
}

export async function resetExerciseTimings(): Promise<ExerciseTimingsMap> {
  const defaults = getDefaultExerciseTimings();
  try {
    await AsyncStorage.removeItem(TIMINGS_STORAGE_KEY);
  } catch (err) {
    console.warn('Failed to reset exercise timings:', err);
  }
  return defaults;
}
