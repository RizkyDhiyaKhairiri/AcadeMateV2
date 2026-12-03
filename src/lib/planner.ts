import type {
  Assignment,
  AssignmentPriorityLevel,
  Course,
  PrioritizedAssignment,
} from '../types/academic';

export function formatRelativeDeadline(
  dueDateIso: string,
  now: Date = new Date()
): {
  hoursRemaining: number;
  label: string;
  severity: 'overdue' | 'urgent' | 'upcoming' | 'nominal';
} {
  const due = new Date(dueDateIso);
  const diffMs = due.getTime() - now.getTime();
  const hoursRemaining = Math.round((diffMs / (1000 * 60 * 60)) * 10) / 10;

  if (hoursRemaining < 0) {
    const overdueHours = Math.abs(Math.round(hoursRemaining));
    if (overdueHours < 24) {
      return {
        hoursRemaining,
        label: `Terlambat ${overdueHours} jam`,
        severity: 'overdue',
      };
    }
    return {
      hoursRemaining,
      label: `Terlambat ${Math.ceil(overdueHours / 24)} hari`,
      severity: 'overdue',
    };
  }

  if (hoursRemaining < 24) {
    const hrs = Math.max(1, Math.round(hoursRemaining));
    return {
      hoursRemaining,
      label: `${hrs} jam lagi`,
      severity: 'urgent',
    };
  }

  const days = Math.ceil(hoursRemaining / 24);
  if (days <= 3) {
    return {
      hoursRemaining,
      label: `${days} hari lagi`,
      severity: 'urgent',
    };
  }

  if (days <= 7) {
    return {
      hoursRemaining,
      label: `${days} hari lagi`,
      severity: 'upcoming',
    };
  }

  return {
    hoursRemaining,
    label: `${days} hari lagi`,
    severity: 'nominal',
  };
}

/**
 * Deterministic Smart Deadline Prioritization algorithm.
 * Combines temporal urgency, task importance, exam/project weight, estimated effort, and course SKS.
 */
export function computeUrgencyScore(
  assignment: Assignment,
  courseCredits: number = 3,
  now: Date = new Date()
): number {
  if (assignment.status === 'completed') return 0;

  const due = new Date(assignment.dueDate);
  const hoursRemaining = (due.getTime() - now.getTime()) / (1000 * 60 * 60);

  let timeScore = 10;
  if (hoursRemaining <= 0) {
    timeScore = 100;
  } else if (hoursRemaining <= 24) {
    timeScore = 88;
  } else if (hoursRemaining <= 72) {
    timeScore = 70;
  } else if (hoursRemaining <= 168) {
    timeScore = 45;
  } else {
    timeScore = Math.max(8, Math.round(40 - (hoursRemaining - 168) / 24));
  }

  const importanceBonus = assignment.importance * 12;
  const typeBonus =
    assignment.type === 'UAS' || assignment.type === 'UTS'
      ? 16
      : assignment.type === 'Proyek'
        ? 10
        : 4;
  const effortBonus = Math.min(12, Math.round(assignment.estimatedHours * 1.5));
  const sksBonus = Math.min(8, courseCredits * 2);

  return Math.round(timeScore + importanceBonus + typeBonus + effortBonus + sksBonus);
}

export function classifyPriorityLevel(score: number): AssignmentPriorityLevel {
  if (score >= 105) return 'critical';
  if (score >= 75) return 'high';
  if (score >= 45) return 'medium';
  return 'low';
}

export function prioritizeAssignments(
  assignments: Assignment[],
  courses: Course[],
  now: Date = new Date()
): PrioritizedAssignment[] {
  const courseMap = new Map(courses.map((c) => [c.id, c]));

  return assignments
    .map((assignment) => {
      const course = courseMap.get(assignment.courseId);
      const deadline = formatRelativeDeadline(assignment.dueDate, now);
      const urgencyScore = computeUrgencyScore(assignment, course?.credits ?? 3, now);
      const priorityLevel = classifyPriorityLevel(urgencyScore);

      return {
        ...assignment,
        urgencyScore,
        priorityLevel,
        hoursRemaining: deadline.hoursRemaining,
        deadlineLabel: deadline.label,
        deadlineSeverity: deadline.severity,
      };
    })
    .sort((a, b) => {
      if (a.status === 'completed' && b.status !== 'completed') return 1;
      if (a.status !== 'completed' && b.status === 'completed') return -1;
      return b.urgencyScore - a.urgencyScore;
    });
}
