import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateCumulativeGpa,
  calculateSemesterGpa,
  getGradePoints,
  simulateTargetGpa,
} from './gpa';
import type { SemesterRecord } from '../types/academic';

test('grade point mapping matches 4.00 scale', () => {
  assert.equal(getGradePoints('A'), 4.0);
  assert.equal(getGradePoints('A-'), 3.75);
  assert.equal(getGradePoints('B+'), 3.5);
  assert.equal(getGradePoints('B'), 3.0);
  assert.equal(getGradePoints('C'), 2.0);
  assert.equal(getGradePoints('E'), 0.0);
});

test('calculateSemesterGpa computes weighted IPS accurately', () => {
  const result = calculateSemesterGpa([
    { id: '1', courseCode: 'TI101', courseName: 'Algoritma', credits: 4, grade: 'A' },
    { id: '2', courseCode: 'TI102', courseName: 'Basis Data', credits: 3, grade: 'B' },
    { id: '3', courseCode: 'TI103', courseName: 'Kalkulus', credits: 3, grade: 'A-' },
  ]);
  // (4*4.0 + 3*3.0 + 3*3.75) / 10 = (16 + 9 + 11.25) / 10 = 36.25 / 10 = 3.63
  assert.equal(result.totalSks, 10);
  assert.equal(result.passedSks, 10);
  assert.equal(result.totalWeightedPoints, 36.25);
  assert.equal(result.ips, 3.63);
});

test('calculateCumulativeGpa aggregates multiple semesters deterministically', () => {
  const semesters: SemesterRecord[] = [
    {
      id: 's1',
      semesterNumber: 1,
      label: 'Semester 1',
      courses: [
        { id: '1', courseCode: 'A1', courseName: 'Course 1', credits: 10, grade: 'A' },
      ],
    },
    {
      id: 's2',
      semesterNumber: 2,
      label: 'Semester 2',
      courses: [
        { id: '2', courseCode: 'A2', courseName: 'Course 2', credits: 10, grade: 'B' },
      ],
    },
  ];
  const res = calculateCumulativeGpa(semesters);
  assert.equal(res.totalSks, 20);
  assert.equal(res.ipk, 3.5);
  assert.equal(res.standingLabel, 'Sangat Memuaskan');
  assert.equal(res.semesterBreakdown[0].ips, 4.0);
  assert.equal(res.semesterBreakdown[0].cumulativeIpk, 4.0);
  assert.equal(res.semesterBreakdown[1].ips, 3.0);
  assert.equal(res.semesterBreakdown[1].cumulativeIpk, 3.5);
});

test('calculateCumulativeGpa weights running IPK by SKS rather than simple average of IPS', () => {
  const semesters: SemesterRecord[] = [
    {
      id: 's1',
      semesterNumber: 1,
      label: 'Semester 1',
      courses: [
        { id: '1', courseCode: 'TI101', courseName: 'Matkul A', credits: 12, grade: 'B' }, // 3.00 * 12 = 36
      ],
    },
    {
      id: 's2',
      semesterNumber: 2,
      label: 'Semester 2',
      courses: [
        { id: '2', courseCode: 'TI201', courseName: 'Matkul B', credits: 24, grade: 'A' }, // 4.00 * 24 = 96
      ],
    },
  ];
  const res = calculateCumulativeGpa(semesters);
  // Weighted IPK = (36 + 96) / 36 = 132 / 36 = 3.67 (NOT simple average 3.50)
  assert.equal(res.semesterBreakdown[0].cumulativeIpk, 3.0);
  assert.equal(res.semesterBreakdown[1].cumulativeIpk, 3.67);
  assert.equal(res.semesterBreakdown[1].cumulativeSks, 36);
  assert.equal(res.ipk, 3.67);
});

test('simulateTargetGpa flags feasible vs infeasible targets accurately', () => {
  const feasible = simulateTargetGpa({
    currentIpk: 3.4,
    completedSks: 60,
    targetIpk: 3.5,
    plannedSks: 20,
  });
  // (3.5 * 80 - 3.4 * 60) / 20 = (280 - 204) / 20 = 3.80
  assert.equal(feasible.feasible, true);
  assert.equal(feasible.requiredIps, 3.8);

  const infeasible = simulateTargetGpa({
    currentIpk: 2.8,
    completedSks: 80,
    targetIpk: 3.5,
    plannedSks: 20,
  });
  assert.equal(infeasible.feasible, false);
  assert.equal(infeasible.maxPossibleIpk, 3.04);
});
