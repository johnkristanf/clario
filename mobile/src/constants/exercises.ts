import { Colors } from '@/constants/theme';
import { ExerciseType, TopicCategory } from '@/types/topics';

export const DEFAULT_FIELDS: TopicCategory[] = [
  { name: 'Technology', description: 'Software, AI, systems, digital tools, and engineering.' },
  { name: 'Business & Work', description: 'Leadership, strategy, startups, economics, and workplace dynamics.' },
  { name: 'Science & Health', description: 'Medicine, biology, physics, climate, and mental well-being.' },
  { name: 'Society & Culture', description: 'Cities, ethics, media, policy, history, and human behavior.' },
  { name: 'Everyday Life', description: 'Personal habits, relationships, routines, and daily decisions.' },
  { name: 'Education', description: 'Learning, teaching, skill-building, and intellectual curiosity.' },
];

export interface ExerciseDefinition {
  id: ExerciseType;
  title: string;
  shortTitle: string;
  description: string;
  prepSeconds: number;
  speakingSeconds: number;
  scoreTitle: string;
  contextLabel: string;
  defaultFramework: string;
  accentColor: string;
}

export const EXERCISES: ExerciseDefinition[] = [
  {
    id: 'timed_speaking',
    title: 'Timed Speaking',
    shortTitle: 'Timed',
    description: 'Think on your feet with structured daily speaking prompts',
    prepSeconds: 30,
    speakingSeconds: 120,
    scoreTitle: 'Overall Score',
    contextLabel: 'Category',
    defaultFramework: 'PREP Framework (Point, Reason, Example, Point)',
    accentColor: Colors.dark.accent,
  },
  {
    id: 'speech_enhancer',
    title: 'Speech Enhancer',
    shortTitle: 'Enhancer',
    description: 'Practice explaining complicated ideas in simpler language',
    prepSeconds: 30,
    speakingSeconds: 90,
    scoreTitle: 'Speech Clarity Score',
    contextLabel: 'Target Audience',
    defaultFramework: 'Analogy Bridge (Familiar Concept, Bridge, New Concept)',
    accentColor: Colors.dark.success,
  },
  {
    id: 'introduction_builder',
    title: 'Introduction Builder',
    shortTitle: 'Intro',
    description: 'Practice introducing yourself in different situations',
    prepSeconds: 20,
    speakingSeconds: 60,
    scoreTitle: 'Introduction Score',
    contextLabel: 'Situation',
    defaultFramework: 'Introduction Arc (Hook, Who You Are, Value, Next Step)',
    accentColor: Colors.dark.warning,
  },
  {
    id: 'story_builder',
    title: 'Story Builder',
    shortTitle: 'Story',
    description: 'Turn an ordinary experience into an engaging story',
    prepSeconds: 30,
    speakingSeconds: 120,
    scoreTitle: 'Storytelling Score',
    contextLabel: 'Story Angle',
    defaultFramework: 'STAR Method (Situation, Task, Action, Result)',
    accentColor: '#a78bfa',
  },
];

export function getExerciseMeta(type?: string | null): ExerciseDefinition {
  return EXERCISES.find((e) => e.id === type) ?? EXERCISES[0];
}
