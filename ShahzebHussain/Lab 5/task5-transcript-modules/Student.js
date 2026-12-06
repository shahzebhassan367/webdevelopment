// Student.js - default export
import { calculateAverage, calculateGPA, calculateGrade } from './gradeUtils.js';

export default class Student {
  constructor(id, name, courses = []) {
    if (!Number.isInteger(id) || id <= 0) {
      throw new TypeError(`Student id must be a positive integer, got ${JSON.stringify(id)}`);
    }
    if (typeof name !== 'string' || name.trim() === '') {
      throw new TypeError(`Student ${id}: name must be a non-empty string`);
    }
    if (!Array.isArray(courses)) {
      throw new TypeError(`Student ${id}: courses must be an array`);
    }
    this.id = id;
    this.name = name.trim();
    this.courses = courses.map((course) => ({ ...course })); // copy, do not keep caller's objects
  }

  getMarks() {
    return this.courses.map((course) => course.marks);
  }

  getAverage() {
    return calculateAverage(this.getMarks());
  }

  getGPA() {
    return calculateGPA(this.getMarks());
  }

  toReport() {
    return {
      id: this.id,
      name: this.name,
      courses: this.courses.map(({ code, marks }) => ({ code, marks, grade: calculateGrade(marks).grade })),
      average: this.getAverage(),
      gpa: this.getGPA()
    };
  }
}
