import test from 'node:test';
import assert from 'node:assert/strict';
import { computeUrgencyScore, prioritizeAssignments } from './planner';
import type { Assignment, Course } from '../types/academic';

const now = new Date('2026-12-02T10:00:00Z');

const courses: Course[] = [
  {
    id: 'c1',
    code: 'IF301',
    name: 'Kecerdasan Buatan',
    credits: 4,
    lecturer: 'Dr. Budi',
    room: 'R.401',
    dayOfWeek: 'Senin',
    startTime: '08:00',
    endTime: '10:30',
    semester: 5,
    colorToken: 'blue',
  },
];

test('prioritizeAssignments ranks urgent exams above distant low-weight tasks and puts completed last', () => {
  const assignments: Assignment[] = [
    {
      id: 'a-far',
      courseId: 'c1',
      title: 'Ringkasan Mingguan',
      description: '',
      dueDate: '2026-12-16T10:00:00Z',
      estimatedHours: 1,
      importance: 1,
      type: 'Tugas',
      status: 'todo',
      createdAt: '2026-12-01T00:00:00Z',
    },
    {
      id: 'a-done',
      courseId: 'c1',
      title: 'Sudah Selesai',
      description: '',
      dueDate: '2026-12-02T12:00:00Z',
      estimatedHours: 2,
      importance: 3,
      type: 'UAS',
      status: 'completed',
      createdAt: '2026-12-01T00:00:00Z',
    },
    {
      id: 'a-urgent',
      courseId: 'c1',
      title: 'UAS Kecerdasan Buatan',
      description: '',
      dueDate: '2026-12-03T08:00:00Z',
      estimatedHours: 6,
      importance: 3,
      type: 'UAS',
      status: 'in_progress',
      createdAt: '2026-12-01T00:00:00Z',
    },
  ];

  const ranked = prioritizeAssignments(assignments, courses, now);
  assert.equal(ranked[0].id, 'a-urgent');
  assert.equal(ranked[1].id, 'a-far');
  assert.equal(ranked[2].id, 'a-done');
  assert.equal(computeUrgencyScore(assignments[1], 4, now), 0);
});
