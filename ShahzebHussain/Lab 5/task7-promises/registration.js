// Task 7 - Promise-Based Multi-Service Registration Engine
// Run: node task7-promises/registration.js

const db = {
  students: {
    101: { id: 101, name: 'Ali', email: 'ali@au.edu.pk', phone: '03001234567', completedCourses: ['CS301'] },
    102: { id: 102, name: 'Sara', email: 'sara@au.edu.pk', phone: '', completedCourses: ['CS301'] },
    103: { id: 103, name: 'Usman', email: 'usman@au.edu.pk', phone: '03111111111', completedCourses: [] }
  },
  courses: {
    CS401: { code: 'CS401', title: 'Web Engineering', prerequisites: ['CS301'], capacity: 2, registered: [] },
    CS402: { code: 'CS402', title: 'Cloud Computing', prerequisites: [], capacity: 0, registered: [] }
  }
};

/** Helper that builds a delayed Promise (Promise creation with resolve / reject). */
function delay(ms, value, shouldFail = false, reason = 'Operation failed') {
  return new Promise((resolve, reject) => {
    setTimeout(() => (shouldFail ? reject(new Error(reason)) : resolve(value)), ms);
  });
}

// ------------------------------------------------------------ services

function getStudent(studentId) {
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      const student = db.students[studentId];
      student ? resolve({ ...student }) : reject(new Error(`Student ${studentId} not found`));
    }, 80);
  });
}

function getCourse(courseCode) {
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      const course = db.courses[courseCode];
      course ? resolve(course) : reject(new Error(`Course ${courseCode} not found`));
    }, 80);
  });
}

function checkPrerequisites(student, course) {
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      // Guard: a throw inside setTimeout would NOT reach .catch(), so reject explicitly
      if (!student || !course) {
        return reject(new TypeError(`checkPrerequisites received student=${student} course=${course}`));
      }
      const missing = course.prerequisites.filter((code) => !student.completedCourses.includes(code));
      missing.length === 0
        ? resolve({ student, course })
        : reject(new Error(`Missing prerequisites for ${course.code}: ${missing.join(', ')}`));
    }, 60);
  });
}

function checkSeats({ student, course }) {
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      if (course.registered.includes(student.id)) {
        return reject(new Error(`${student.name} is already registered in ${course.code}`));
      }
      if (course.registered.length >= course.capacity) {
        return reject(new Error(`Course ${course.code} is full`));
      }
      return resolve({ student, course });
    }, 60);
  });
}

function registerStudent({ student, course }) {
  return new Promise((resolve) => {
    setTimeout(() => {
      course.registered.push(student.id); // intended mutation (registration)
      resolve({ studentId: student.id, course: course.code, status: 'REGISTERED', student });
    }, 60);
  });
}

function sendEmail(student, courseCode) {
  return delay(100, `Email sent to ${student.email}`, !student.email, 'No email address');
}

function sendSMS(student, courseCode) {
  // fails when the student has no phone number
  return delay(120, `SMS sent to ${student.phone}`, !student.phone, 'SMS gateway: no phone number on record');
}

function writeAuditLog(registration) {
  return delay(50, `AUDIT ${new Date().toISOString()} ${registration.studentId} -> ${registration.course}`);
}

// ------------------------------------------------------------ Part A: registration chain

function registerChain(studentId, courseCode) {
  return getStudent(studentId)
    .then((student) => {
      // RETURN is required, otherwise the next .then receives undefined.
      // Promise.all passes the student forward together with the course.
      return Promise.all([student, getCourse(courseCode)]);
    })
    .then(([student, course]) => checkPrerequisites(student, course)) // expression body returns automatically
    .then((data) => checkSeats(data))
    .then((data) => registerStudent(data));
}

// Demonstration of the "missing return" bug
function brokenChain(studentId, courseCode) {
  return getStudent(studentId)
    .then((student) => {
      getCourse(courseCode); // BUG: no return -> next stage receives undefined
    })
    .then((course) => {
      console.log('   broken chain received course =', course);
      return checkPrerequisites({ completedCourses: [] }, course); // will throw on undefined
    });
}

// ------------------------------------------------------------ Part B: post-registration

function runPostRegistration(registration) {
  const services = [
    { service: 'Email', task: sendEmail(registration.student, registration.course) },
    { service: 'SMS', task: sendSMS(registration.student, registration.course) },
    { service: 'Audit', task: writeAuditLog(registration) }
  ];

  // allSettled: start all three independently and wait for every one,
  // even if some fail (Promise.all would reject as soon as one fails).
  return Promise.allSettled(services.map((s) => s.task)).then((outcomes) =>
    outcomes.map((outcome, index) => ({
      service: services[index].service,
      status: outcome.status,
      detail: outcome.status === 'fulfilled' ? outcome.value : outcome.reason.message
    }))
  );
}

// ------------------------------------------------------------ Part C: server selection

function fetchCourseFromServer(serverName, ms, shouldFail) {
  return delay(ms, { server: serverName, course: db.courses.CS401.title }, shouldFail, `${serverName} is down`);
}

function getCourseFromFastestHealthyServer() {
  // Promise.any -> first FULFILLED result, ignores rejections unless ALL fail.
  // Promise.race would return the first SETTLED one - a fast failure would win.
  return Promise.any([
    fetchCourseFromServer('Server-A (fast but failing)', 50, true),
    fetchCourseFromServer('Server-B (slower but healthy)', 150, false)
  ]);
}

// ------------------------------------------------------------ main flow

function printHeader(title) {
  console.log(`\n=== ${title} ===`);
}

function runAll() {
  printHeader('Part A - Successful registration chain (Ali -> CS401)');
  return registerChain(101, 'CS401')
    .then((registration) => {
      const { student, ...confirmation } = registration;
      console.log('Confirmation:', confirmation);

      printHeader('Part B - Post-registration services (Promise.allSettled)');
      return runPostRegistration(registration);
    })
    .then((report) => console.table(report))
    .then(() => {
      printHeader('Part B - Sara has no phone -> SMS rejected, others still fulfilled');
      return registerChain(102, 'CS401').then(runPostRegistration);
    })
    .then((report) => console.table(report))
    .then(() => {
      printHeader('Part A - Failure cases (each stops the chain at the failing stage)');
      const failing = [
        ['Unknown student', 999, 'CS401'],
        ['Unknown course', 101, 'XX999'],
        ['Missing prerequisite', 103, 'CS401'],
        ['Course full (capacity 0)', 101, 'CS402'],
        ['Already registered', 101, 'CS401']
      ];
      // run them one after another to keep output readable
      return failing.reduce(
        (chain, [label, id, code]) =>
          chain.then(() =>
            registerChain(id, code)
              .then(() => console.log(`[unexpected success] ${label}`))
              .catch((error) => console.log(`[caught] ${label}: ${error.message}`))
              .finally(() => console.log(`   (finally) cleanup after: ${label}`))
          ),
        Promise.resolve()
      );
    })
    .then(() => {
      printHeader('Missing return demo');
      return brokenChain(101, 'CS401').catch((error) =>
        console.log(`Broken chain failed as expected -> ${error.name}: ${error.message}`)
      );
    })
    .then(() => {
      printHeader('Part C - Promise.any (first SUCCESSFUL server)');
      return getCourseFromFastestHealthyServer();
    })
    .then((result) => {
      console.log('Promise.any picked:', result);
      printHeader('Part C - compare with Promise.race (first SETTLED)');
      return Promise.race([
        fetchCourseFromServer('Server-A (fast but failing)', 50, true),
        fetchCourseFromServer('Server-B (slower but healthy)', 150, false)
      ])
        .then((value) => console.log('race picked:', value))
        .catch((error) => console.log('race rejected because the fastest server failed:', error.message));
    })
    .then(() => {
      printHeader('Part C - all servers down -> AggregateError');
      return Promise.any([
        fetchCourseFromServer('Server-A', 30, true),
        fetchCourseFromServer('Server-B', 40, true)
      ]).catch((error) => console.log(`${error.name}: ${error.errors.map((e) => e.message).join(' | ')}`));
    })
    .then(() => {
      printHeader('Promise.all - independent lookups where ALL are required');
      // Before registering we need BOTH student and course; if either fails, stop.
      return Promise.all([getStudent(103), getCourse('CS401')])
        .then(([student, course]) => console.log(`Loaded ${student.name} and ${course.code} together`))
        .catch((error) => console.log('Promise.all failed:', error.message));
    })
    .catch((error) => console.log('Unexpected error:', error))
    .finally(() => {
      console.log(`
Combinator choices
------------------
Promise.all        : several independent results that are ALL required (fail fast).
Promise.allSettled : Email / SMS / Audit - we want the status of every service even if one fails.
Promise.any        : two course servers - accept the first SUCCESSFUL response; a fast failure must
                     not win. Only rejects (AggregateError) if every server fails.
Promise.race       : would return the first SETTLED promise, so a quick failure from Server-A would
                     reject the whole lookup even though Server-B was healthy -> wrong choice here
                     (race is better suited for timeouts).
`);
    });
}

runAll();
