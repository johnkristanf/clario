import { BaseApiService } from './base';
import { ExerciseType, Topic, TopicCategory, TopicDifficulty } from '@/types/topics';

export class TopicsService extends BaseApiService {
  async getDailyTopic(
    userId?: string,
    difficulty?: TopicDifficulty | string,
    exerciseType: ExerciseType = 'timed_speaking',
    category?: string | null,
    field?: string | null
  ): Promise<Topic> {
    return this.get<Topic>('/topics/daily', {
      user_id: userId,
      difficulty,
      exercise_type: exerciseType,
      category: category ?? undefined,
      field: field ?? undefined,
    });
  }

  async getWeaknessFocusedTopic(userId: string): Promise<Topic> {
    return this.get<Topic>('/topics/weakness-focused', {
      user_id: userId,
    });
  }

  async getCategories(exerciseType: ExerciseType = 'timed_speaking'): Promise<TopicCategory[]> {
    return this.get<TopicCategory[]>('/topics/categories', {
      exercise_type: exerciseType,
    });
  }

  async getFields(): Promise<TopicCategory[]> {
    return this.get<TopicCategory[]>('/topics/fields');
  }

  async getTopicById(topicId: number): Promise<Topic> {
    return this.get<Topic>(`/topics/${topicId}`);
  }

  async generateAiTopic(
    userId: string,
    preferredDifficulty?: TopicDifficulty | string,
    preferredCategory?: string | null,
    preferredFramework?: string | null,
    exerciseType: ExerciseType = 'timed_speaking',
    preferredField?: string | null
  ): Promise<Topic> {
    return this.post<Topic>('/topics/generate', {
      user_id: userId,
      exercise_type: exerciseType,
      preferred_difficulty: preferredDifficulty ?? null,
      preferred_category: preferredCategory ?? null,
      preferred_field: preferredField ?? null,
      preferred_framework: preferredFramework ?? null,
    });
  }
}

export const topicsService = new TopicsService();
