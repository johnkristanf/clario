import { BaseApiService } from './base';
import { ExerciseType, Topic, TopicCategory, TopicDifficulty } from '@/types/topics';

export class TopicsService extends BaseApiService {
  async getDailyTopic(
    userId?: string,
    difficulty?: TopicDifficulty | string,
    exerciseType: ExerciseType = 'timed_speaking',
    category?: string | null
  ): Promise<Topic> {
    return this.get<Topic>('/topics/daily', {
      user_id: userId,
      difficulty,
      exercise_type: exerciseType,
      category: category ?? undefined,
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

  async getTopicById(topicId: number): Promise<Topic> {
    return this.get<Topic>(`/topics/${topicId}`);
  }

  async generateAiTopic(
    userId: string,
    preferredDifficulty?: TopicDifficulty | string,
    preferredCategory?: string | null,
    preferredFramework?: string | null,
    exerciseType: ExerciseType = 'timed_speaking'
  ): Promise<Topic> {
    return this.post<Topic>('/topics/generate', {
      user_id: userId,
      exercise_type: exerciseType,
      preferred_difficulty: preferredDifficulty ?? null,
      preferred_category: preferredCategory ?? null,
      preferred_framework: preferredFramework ?? null,
    });
  }

  async createCustomTopic(params: {
    userId: string;
    exerciseType: ExerciseType;
    title: string;
    prompt: string;
    category?: string | null;
    difficulty?: TopicDifficulty | string;
  }): Promise<Topic> {
    return this.post<Topic>('/topics/custom', {
      user_id: params.userId,
      exercise_type: params.exerciseType,
      title: params.title,
      prompt: params.prompt,
      category: params.category ?? null,
      difficulty: params.difficulty ?? 'Intermediate',
    });
  }
}

export const topicsService = new TopicsService();
