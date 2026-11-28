import { BaseApiService } from './base';
import { Topic, TopicCategory, TopicDifficulty } from '@/types/topics';

export class TopicsService extends BaseApiService {
  async getDailyTopic(userId?: string, difficulty?: TopicDifficulty | string): Promise<Topic> {
    return this.get<Topic>('/topics/daily', {
      user_id: userId,
      difficulty,
    });
  }

  async getWeaknessFocusedTopic(userId: string): Promise<Topic> {
    return this.get<Topic>('/topics/weakness-focused', {
      user_id: userId,
    });
  }

  async getCategories(): Promise<TopicCategory[]> {
    return this.get<TopicCategory[]>('/topics/categories');
  }

  async getTopicById(topicId: number): Promise<Topic> {
    return this.get<Topic>(`/topics/${topicId}`);
  }

  async generateAiTopic(
    userId: string,
    preferredDifficulty?: TopicDifficulty | string,
    preferredCategory?: string | null,
    preferredFramework?: string | null
  ): Promise<Topic> {
    return this.post<Topic>('/topics/generate', {
      user_id: userId,
      preferred_difficulty: preferredDifficulty ?? null,
      preferred_category: preferredCategory ?? null,
      preferred_framework: preferredFramework ?? null,
    });
  }
}

export const topicsService = new TopicsService();
