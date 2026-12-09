import { Platform } from 'react-native';
import { File as ExpoFile } from 'expo-file-system';
import { BaseApiService } from './base';
import { ExerciseType } from '@/types/topics';
import {
  PracticeSession,
  UserHistory,
  UserMetrics,
  UploadSpeechSessionResponse,
} from '@/types/sessions';

export type ExerciseFilter = ExerciseType | 'all';

export class SessionsService extends BaseApiService {
  async uploadSpeechSession(
    audioUri: string,
    userId: string,
    topicId?: number
  ): Promise<UploadSpeechSessionResponse> {
    const formData = new FormData();
    const filename = audioUri.split('/').pop() || 'recording.m4a';

    if (Platform.OS === 'web') {
      const response = await fetch(audioUri);
      const blob = await response.blob();
      formData.append('audio', blob, filename);
    } else {
      const file = new ExpoFile(audioUri);
      formData.append('audio', file as unknown as Blob);
    }

    formData.append('user_id', userId);
    if (topicId !== undefined && topicId !== null) {
      formData.append('topic_id', topicId.toString());
    }

    return this.post<UploadSpeechSessionResponse>('/sessions/upload', formData);
  }

  async getSessionDetails(sessionId: string): Promise<PracticeSession> {
    return this.get<PracticeSession>(`/sessions/${encodeURIComponent(sessionId)}`);
  }

  async getUserHistory(userId: string, exerciseType?: ExerciseFilter): Promise<UserHistory> {
    return this.get<UserHistory>(
      `/sessions/user/${encodeURIComponent(userId)}/history`,
      exerciseType && exerciseType !== 'all' ? { exercise_type: exerciseType } : undefined
    );
  }

  async getUserMetrics(
    userId: string,
    days?: number | null,
    exerciseType?: ExerciseFilter
  ): Promise<UserMetrics> {
    const params: Record<string, string | number> = {};
    if (days !== undefined && days !== null) params.days = days;
    if (exerciseType && exerciseType !== 'all') params.exercise_type = exerciseType;
    return this.get<UserMetrics>(
      `/sessions/user/${encodeURIComponent(userId)}/metrics`,
      Object.keys(params).length > 0 ? params : undefined
    );
  }
}

export const sessionsService = new SessionsService();
