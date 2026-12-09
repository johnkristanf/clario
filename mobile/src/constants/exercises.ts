import { Colors } from '@/constants/theme';
import { ExerciseType } from '@/types/topics';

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
  customTitlePlaceholder: string;
  customPromptPlaceholder: string;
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
    customTitlePlaceholder: '',
    customPromptPlaceholder: '',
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
    customTitlePlaceholder: 'e.g., How Blockchain Works',
    customPromptPlaceholder: 'What complicated idea do you want to explain simply?',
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
    customTitlePlaceholder: 'e.g., Product Designer Coffee Chat',
    customPromptPlaceholder: 'Describe the room or person you are introducing yourself to.',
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
    customTitlePlaceholder: 'e.g., The Delayed Morning Train',
    customPromptPlaceholder: 'Describe an ordinary moment you want to turn into a story.',
    accentColor: '#a78bfa',
  },
];

export function getExerciseMeta(type?: string | null): ExerciseDefinition {
  return EXERCISES.find((e) => e.id === type) ?? EXERCISES[0];
}
