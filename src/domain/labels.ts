import { tr } from '../i18n';
import type { ExerciseType } from '../model/types';

export const EXERCISE_TYPE_LABEL: Record<ExerciseType, string> = {
  weight_reps: tr('Gewicht × Wdh.'),
  bodyweight: tr('Körpergewicht'),
  time_distance: tr('Zeit / Distanz'),
};
