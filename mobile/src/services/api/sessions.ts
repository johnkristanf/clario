import { Platform } from 'react-native';
import { File as ExpoFile, UploadType } from 'expo-file-system';
import { BaseApiService } from './base';
import { ExerciseType } from '@/types/topics';
import {
  PracticeSession,
  UserHistory,
  UserMetrics,
  UploadSpeechSessionResponse,
} from '@/types/sessions';

export type ExerciseFilter = ExerciseType | 'all';

function inferMediaMimeType(filename: string): string | undefined {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.mp4')) return 'video/mp4';
  if (lower.endsWith('.mov')) return 'video/quicktime';
  if (lower.endsWith('.m4a')) return 'audio/mp4';
  if (lower.endsWith('.wav')) return 'audio/wav';
  return undefined;
}

export class SessionsService extends BaseApiService {
  async uploadSpeechSession(
    audioUri: string,
    userId: string,
    topicId?: number
  ): Promise<UploadSpeechSessionResponse> {
    const filename = audioUri.split('/').pop() || 'recording.m4a';

    if (Platform.OS === 'web') {
      const formData = new FormData();
      const response = await fetch(audioUri);
      const blob = await response.blob();
      formData.append('audio', blob, filename);
      formData.append('user_id', userId);
      if (topicId !== undefined && topicId !== null) {
        formData.append('topic_id', topicId.toString());
      }
      return this.post<UploadSpeechSessionResponse>('/sessions/upload', formData);
    }

    // Stream natively via UploadType.MULTIPART instead of passing ExpoFile as a Blob
    // to fetch(), which calls FileSystem.bytes() and loads the whole video into memory.
    const file = new ExpoFile(audioUri);
    const parameters: Record<string, string> = { user_id: userId };
    if (topicId !== undefined && topicId !== null) {
      parameters.topic_id = topicId.toString();
    }

    const result = await file.upload(`${this.baseUrl}/sessions/upload`, {
      httpMethod: 'POST',
      uploadType: UploadType.MULTIPART,
      fieldName: 'audio',
      mimeType: inferMediaMimeType(filename),
      headers: { Accept: 'application/json' },
      parameters,
    });

    if (result.status < 200 || result.status >= 300) {
      throw new Error(`Request to /sessions/upload failed: ${result.body || result.status}`);
    }

    return JSON.parse(result.body) as UploadSpeechSessionResponse;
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
