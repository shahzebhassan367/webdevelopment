// transcriptService.js - JSON transcript processing
import Student from './Student.js'; // default import
import { validateMarks, calculateAverage as averageOf } from './gradeUtils.js'; // named import + alias

/** Parses JSON safely. Malformed JSON becomes a clear SyntaxError. */
export function parseTranscriptJSON(rawData) {
  if (typeof rawData !== 'string' || rawData.trim() === '') {
    throw new TypeError('Transcript data must be a non-empty JSON string');
  }
  let parsed;
  try {
    parsed = JSON.parse(rawData);
  } catch (error) {
    throw new SyntaxError(`Malformed JSON: ${error.message}`);
  }
  if (!Array.isArray(parsed)) {
    throw new TypeError('Transcript JSON must be an array of students');
  }
  return parsed;
}

/** Validates the parsed records and turns them into Student objects. */
export function validateStudents(records) {
  const seenIds = new Set();

  return records.map((record, index) => {
    if (record === null || typeof record !== 'object') {
      throw new TypeError(`Record #${index} is not an object`);
    }
    const { id, name, courses } = record;

    if (id === undefined || id === null) {
      throw new TypeError(`Record #${index} (${name ?? 'no name'}) is missing a student id`);
    }
    if (seenIds.has(id)) {
      throw new Error(`Duplicate student id: ${id}`);
    }
    seenIds.add(id);

    if (!Array.isArray(courses)) {
      throw new TypeError(`Student ${id}: courses must be an array`);
    }
    courses.forEach((course, courseIndex) => {
      if (typeof course?.code !== 'string' || course.code.trim() === '') {
        throw new TypeError(`Student ${id}: course #${courseIndex} is missing a course code`);
      }
      try {
        validateMarks(course.marks);
      } catch (error) {
        // keep the original error type (RangeError / TypeError) but add context
        throw new error.constructor(`Student ${id}, course ${course.code}: ${error.message}`);
      }
    });

    return new Student(id, name, courses);
  });
}

/** Full pipeline: JSON string -> report object. */
export function generateReport(rawData) {
  const students = validateStudents(parseTranscriptJSON(rawData));
  const studentReports = students.map((student) => student.toReport());

  return {
    generatedAt: new Date().toISOString(),
    totalStudents: studentReports.length,
    classAverage: averageOf(studentReports.map((s) => s.average)),
    students: studentReports
  };
}

export function reportToJSON(report) {
  return JSON.stringify(report, null, 2);
}
