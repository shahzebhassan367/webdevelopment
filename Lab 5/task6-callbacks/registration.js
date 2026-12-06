// Task 6 - Legacy Course Registration Service Using Callbacks
// Run: node task6-callbacks/registration.js
// Rules: setTimeout + error-first callbacks only. No Promises, no async/await.

const DELAY = 100;

// In-memory "legacy database". registerCourse() is the only function that mutates it
// (registration explicitly requires changing state).
const db = {
  students: {
    101: { id: 101, name: 'Ali', completedCourses: ['CS301', 'CS302'] },
    102: { id: 102, name: 'Sara', completedCourses: ['CS301'] },
    103: { id: 103, name: 'Usman', completedCourses: [] }
  },
  courses: {
    CS401: { code: 'CS401', title: 'Web Engineering', prerequisites: ['CS301'], capacity: 3, registered: [102] },
    CS402: { code: 'CS402', title: 'Cloud Computing', prerequisites: ['CS302'], capacity: 1, registered: [999] },
    CS101: { code: 'CS101', title: 'Programming Fundamentals', prerequisites: [], capacity: 5, registered: [] }
  }
};

// ------------------------------------------------------------ async operations

function loadStudent(studentId, callback) {
  setTimeout(() => {
    const student = db.students[studentId];
    if (!student) {
      return callback(new Error(`Student ${studentId} does not exist`));
    }
    return callback(null, { ...student });
  }, DELAY);
}

function checkPrerequisites(student, courseCode, callback) {
  setTimeout(() => {
    const course = db.courses[courseCode];
    if (!course) {
      return callback(new Error(`Course ${courseCode} does not exist`));
    }
    const missing = course.prerequisites.filter((code) => !student.completedCourses.includes(code));
    if (missing.length > 0) {
      return callback(new Error(`Prerequisite not completed: ${missing.join(', ')}`));
    }
    return callback(null, { student, course });
  }, DELAY);
}

function checkSeats(data, callback) {
  setTimeout(() => {
    const { student, course } = data;
    if (course.registered.includes(student.id)) {
      return callback(new Error(`Student ${student.id} is already registered in ${course.code}`));
    }
    if (course.registered.length >= course.capacity) {
      return callback(new Error(`Course ${course.code} is full (${course.capacity} seats)`));
    }
    return callback(null, data);
  }, DELAY);
}

function registerCourse(data, callback) {
  setTimeout(() => {
    const { student, course } = data;
    try {
      // Re-check: state could have changed between checkSeats and now
      if (course.registered.includes(student.id)) {
        throw new Error(`Student ${student.id} is already registered in ${course.code}`);
      }
      course.registered.push(student.id); // intended mutation
    } catch (error) {
      return callback(error);
    }
    return callback(null, { studentId: student.id, course: course.code, status: 'REGISTERED' });
  }, DELAY);
}

// ------------------------------------------------------------ workflow (nested callbacks)

function registerStudentForCourse(studentId, courseCode, callback) {
  loadStudent(studentId, (error, student) => {
    if (error) return callback(error); // stop immediately
    checkPrerequisites(student, courseCode, (error, data) => {
      if (error) return callback(error);
      checkSeats(data, (error, seatData) => {
        if (error) return callback(error);
        registerCourse(seatData, (error, confirmation) => {
          if (error) return callback(error);
          return callback(null, confirmation);
        });
      });
    });
  });
}

// ------------------------------------------------------------ tests

const testCases = [
  { label: 'Success', studentId: 101, course: 'CS401' },
  { label: 'Student does not exist', studentId: 999, course: 'CS401' },
  { label: 'Prerequisite not completed', studentId: 103, course: 'CS401' },
  { label: 'Course is full', studentId: 101, course: 'CS402' },
  { label: 'Already registered', studentId: 102, course: 'CS401' },
  { label: 'Same student again (registered by first case)', studentId: 101, course: 'CS401' },
  { label: 'Course with no prerequisites (boundary)', studentId: 103, course: 'CS101' },
  { label: 'Unknown course', studentId: 101, course: 'XX000' }
];

// Run the cases one after another, each starting only after the previous callback fires
function runCase(index) {
  if (index >= testCases.length) {
    console.log('\nFinal CS401 registrations:', db.courses.CS401.registered);
    printExplanation();
    return;
  }
  const { label, studentId, course } = testCases[index];
  registerStudentForCourse(studentId, course, (error, confirmation) => {
    if (error) {
      console.log(`[FAIL] ${label} -> ${error.message}`);
    } else {
      console.log(`[ OK ] ${label} ->`, confirmation);
    }
    runCase(index + 1);
  });
}

function printExplanation() {
  console.log(`
Why callback-based dependent workflows become hard to maintain
--------------------------------------------------------------
1. Callback nesting ("callback hell" / pyramid of doom): every step depends on the
   previous result, so each new step is one more level of indentation inside the
   previous callback. With 4 steps it is readable; with 10 it is not.
2. Repeated error handling: every level must check "if (error) return callback(error)".
   Forgetting one check (or the "return") lets the workflow continue after a failure
   or calls the final callback twice.
3. No central catch: a try/catch around loadStudent() cannot catch errors thrown later
   inside setTimeout, so every async boundary must forward errors manually.
4. Exactly-once rule: each operation must call its callback once and only once; that is
   easy to break with an extra branch, a missing return, or an exception after a callback.
5. Changing the order, adding a step, or running steps in parallel requires restructuring
   the whole nested pyramid. Promises / async-await (Tasks 7 & 8) flatten this.
`);
}

console.log('=== Legacy callback registration ===');
runCase(0);
