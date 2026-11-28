import { Platform } from 'react-native';
import { File as ExpoFile } from 'expo-file-system';
import { BaseApiService } from './base';
import {
  PracticeSession,
  UserHistory,
  UserMetrics,
  UploadSpeechSessionResponse,
} from '@/types/sessions';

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

  async getUserHistory(userId: string): Promise<UserHistory> {
    return this.get<UserHistory>(`/sessions/user/${encodeURIComponent(userId)}/history`);
  }

  async getUserMetrics(userId: string, days?: number | null): Promise<UserMetrics> {
    return this.get<UserMetrics>(
      `/sessions/user/${encodeURIComponent(userId)}/metrics`,
      days !== undefined && days !== null ? { days } : undefined
    );
  }
}

export const sessionsService = new SessionsService();
