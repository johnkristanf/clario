import { Topic } from './topics';
import { SpeechEvaluation } from './evaluations';

export interface PracticeSession {
  id: string;
  user_id: string;
  topic_id: number | null;
  audio_url: string;
  duration_seconds: number;
  status: 'processing' | 'completed' | 'failed';
  error_message: string | null;
  created_at: string;
  topic?: Topic | null;
  evaluation?: SpeechEvaluation | null;
}

export interface UserProgressionDimension {
  dimension: string;
  current_average: number;
  initial_average: number;
  change: number;
}

export interface UserHistory {
  user_id: string;
  total_sessions: number;
  streak_days: number;
  dimension_progression: UserProgressionDimension[];
  persistent_weaknesses: string[];
  recent_sessions: PracticeSession[];
}

export interface DailyPracticePoint {
  date: string;
  minutes: number;
}

export interface DailyMetricPoint {
  date: string;
  words_per_minute: number;
  overall_score: number;
  clarity_score: number;
  filler_words: number;
  session_count: number;
}

export interface UserMetrics {
  user_id: string;
  days: number | null;
  practice_minutes: DailyPracticePoint[];
  trends: DailyMetricPoint[];
}

export interface UploadSpeechSessionResponse {
  session_id: string;
  status: string;
  audio_url: string;
}
