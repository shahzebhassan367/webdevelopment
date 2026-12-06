// Task 2 - Academic Performance Intelligence Engine
// Run: node task2-performance/performance.js

const PASS_MARK = 50;

const GRADING_POLICY = [
  { min: 85, grade: 'A', gradePoints: 4.0 },
  { min: 80, grade: 'A-', gradePoints: 3.67 },
  { min: 75, grade: 'B+', gradePoints: 3.33 },
  { min: 70, grade: 'B', gradePoints: 3.0 },
  { min: 65, grade: 'B-', gradePoints: 2.67 },
  { min: 60, grade: 'C+', gradePoints: 2.33 },
  { min: 50, grade: 'C', gradePoints: 2.0 },
  { min: 0, grade: 'F', gradePoints: 0.0 }
];

const isValidMarks = (marks) => typeof marks === 'number' && Number.isFinite(marks) && marks >= 0 && marks <= 100;

const round2 = (value) => Math.round(value * 100) / 100;

/** A. grade / status / gradePoints for one mark */
function getGradeInfo(marks) {
  if (!isValidMarks(marks)) {
    return { grade: 'N/A', gradePoints: null, status: 'INVALID' };
  }
  const { grade, gradePoints } = GRADING_POLICY.find((band) => marks >= band.min);
  return { grade, gradePoints, status: marks >= PASS_MARK ? 'PASS' : 'FAIL' };
}

/** A. Result processing: map() returns NEW objects, results is not touched */
function processResults(results) {
  return results.map((student) => ({ ...student, ...getGradeInfo(student.marks) }));
}

/**
 * B. Ranked merit list
 * sort() MUTATES the array it is called on, so we sort a copy made with slice().
 */
function rankStudents(results) {
  return results
    .slice()
    .sort((a, b) => b.marks - a.marks || a.name.localeCompare(b.name))
    .map((student, index) => ({ rank: index + 1, ...student }));
}

/** C. Department statistics - works for any department name (CS, SE, AI, DS ...) */
function departmentStatistics(results) {
  const grouped = results.reduce((acc, { department, marks }) => {
    const current = acc[department] ?? { students: 0, total: 0, highest: -Infinity, passed: 0 };
    acc[department] = {
      students: current.students + 1,
      total: current.total + marks,
      highest: Math.max(current.highest, marks),
      passed: current.passed + (marks >= PASS_MARK ? 1 : 0)
    };
    return acc;
  }, {});

  return Object.fromEntries(
    Object.entries(grouped).map(([department, { students, total, highest, passed }]) => [
      department,
      { students, average: round2(total / students), highest, passed, failed: students - passed }
    ])
  );
}

/** D. Academic queries */
function academicQueries(results) {
  const overallAverage = results.length
    ? round2(results.reduce((sum, s) => sum + s.marks, 0) / results.length)
    : 0;

  return {
    firstAbove85: results.find((s) => s.marks > 85) ?? null,
    firstFailedIndex: results.findIndex((s) => s.marks < PASS_MARK), // -1 if nobody failed
    anyFailed: results.some((s) => s.marks < PASS_MARK),
    allMarksValid: results.every((s) => isValidMarks(s.marks)),
    overallAverage,
    aboveAverage: results.filter((s) => s.marks > overallAverage).map((s) => s.name),
    topThree: rankStudents(results).slice(0, 3).map((s) => s.name)
  };
}

// ---------------------------------------------------------------- Demo / tests

const results = [
  { id: 1, name: 'Ali', department: 'CS', course: 'FSWD', marks: 82 },
  { id: 2, name: 'Sara', department: 'CS', course: 'FSWD', marks: 91 },
  { id: 3, name: 'Usman', department: 'SE', course: 'FSWD', marks: 47 },
  { id: 4, name: 'Hina', department: 'AI', course: 'FSWD', marks: 73 },
  { id: 5, name: 'Ahmed', department: 'SE', course: 'FSWD', marks: 64 },
  { id: 6, name: 'Zoya', department: 'AI', course: 'FSWD', marks: 91 }
];
const originalOrder = results.map((s) => s.id).join(',');

console.log('=== A. Result Processing ===');
console.table(processResults(results));

console.log('=== B. Ranked Merit List (Sara & Zoya tie on 91 -> alphabetical) ===');
console.table(rankStudents(results));
console.log('Original array order unchanged:', results.map((s) => s.id).join(',') === originalOrder);

console.log('\n=== C. Department Statistics ===');
console.log(departmentStatistics(results));

console.log('\n=== D. Academic Queries ===');
console.log(academicQueries(results));

console.log('\n=== forEach report ===');
processResults(results).forEach(({ name, marks, grade, status }) =>
  console.log(`${name.padEnd(6)} ${String(marks).padStart(3)}  ${grade.padEnd(2)}  ${status}`)
);

// New department appears later -> no code change needed
console.log('\n=== New department DS added ===');
const withNewDept = [...results, { id: 7, name: 'Bilal', department: 'DS', course: 'FSWD', marks: 88 }];
console.log(departmentStatistics(withNewDept));

// Boundary grade checks
console.log('\n=== Boundary grade checks ===');
[100, 85, 84, 80, 75, 70, 65, 60, 50, 49, 0].forEach((m) => console.log(m, '->', getGradeInfo(m).grade));

// Invalid data
console.log('\n=== Invalid data ===');
const badData = [...results, { id: 8, name: 'Ghost', department: 'CS', course: 'FSWD', marks: 120 }];
console.log('every() marks valid:', academicQueries(badData).allMarksValid);
console.log('grade for 120:', getGradeInfo(120), '| grade for "80":', getGradeInfo('80'));

// Empty array edge case
console.log('\n=== Empty array ===');
console.log(academicQueries([]));

export { getGradeInfo, processResults, rankStudents, departmentStatistics, academicQueries };
