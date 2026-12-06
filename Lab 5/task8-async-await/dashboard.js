// Task 8 - Concurrent Academic API Aggregator with async/await
// Run: node task8-async-await/dashboard.js

// ------------------------------------------------------------ custom error types

class HttpError extends Error {
  constructor(url, status, statusText) {
    super(`HTTP ${status} ${statusText} for ${url}`);
    this.name = 'HttpError';
    this.status = status;
    this.url = url;
  }
}

class NetworkError extends Error {
  constructor(url, cause) {
    super(`Network failure while requesting ${url}: ${cause.message}`);
    this.name = 'NetworkError';
    this.cause = cause;
  }
}

class InvalidJSONError extends Error {
  constructor(url, cause) {
    super(`Invalid JSON received from ${url}: ${cause.message}`);
    this.name = 'InvalidJSONError';
    this.cause = cause;
  }
}

class TimeoutError extends Error {
  constructor(url, ms) {
    super(`Request to ${url} timed out after ${ms} ms`);
    this.name = 'TimeoutError';
  }
}

// ------------------------------------------------------------ fake API data

const API_DATA = {
  '/users': [
    { id: 1, name: 'Ali', role: 'student', department: 'CS' },
    { id: 2, name: 'Sara', role: 'student', department: 'CS' },
    { id: 3, name: 'Usman', role: 'student', department: 'SE' },
    { id: 4, name: 'Hina', role: 'student', department: 'AI' },
    { id: 5, name: 'Ahmed', role: 'student', department: 'SE' },
    { id: 6, name: 'Dr. Sana', role: 'faculty', department: 'CS' }
  ],
  '/courses': [
    { code: 'FSWD', title: 'Full Stack Web Development' },
    { code: 'DB', title: 'Database Systems' },
    { code: 'AI', title: 'Artificial Intelligence' }
  ],
  '/results': [
    { studentId: 1, course: 'FSWD', marks: 82 },
    { studentId: 1, course: 'DB', marks: 76 },
    { studentId: 2, course: 'FSWD', marks: 91 },
    { studentId: 2, course: 'DB', marks: 88 },
    { studentId: 3, course: 'FSWD', marks: 47 },
    { studentId: 3, course: 'DB', marks: 41 },
    { studentId: 4, course: 'AI', marks: 73 },
    { studentId: 5, course: 'FSWD', marks: 64 }
  ]
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Builds a Response-shaped object: ok, status, statusText, json() */
function makeResponse(status, statusText, bodyText) {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText,
    async json() {
      return JSON.parse(bodyText); // throws SyntaxError on invalid JSON, like the real fetch
    }
  };
}

/**
 * fakeFetch behaves like the Fetch API:
 *  - resolves with a response for ANY HTTP status (404/500 do not reject)
 *  - rejects with TypeError on network failure
 *  - honours an AbortSignal (rejects with AbortError)
 *
 * Simulated routes: /users /courses /results (200), /missing (404), /server-error (500),
 * /network-fail, /bad-json, /slow
 */
async function fakeFetch(url, options = {}) {
  const { signal } = options;
  const latency = url === '/slow' ? 2000 : 300;

  await new Promise((resolve, reject) => {
    if (signal?.aborted) {
      return reject(new DOMException('The operation was aborted.', 'AbortError'));
    }
    const timer = setTimeout(resolve, latency);
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        reject(new DOMException('The operation was aborted.', 'AbortError'));
      },
      { once: true }
    );
  });

  switch (url) {
    case '/users':
    case '/courses':
    case '/results':
    case '/slow':
      return makeResponse(200, 'OK', JSON.stringify(API_DATA[url] ?? { message: 'slow but fine' }));
    case '/server-error':
      return makeResponse(500, 'Internal Server Error', '{"error":"boom"}');
    case '/network-fail':
      throw new TypeError('fetch failed');
    case '/bad-json':
      return makeResponse(200, 'OK', '{ "users": [1, 2, ');
    default:
      return makeResponse(404, 'Not Found', '{"error":"not found"}');
  }
}

// ------------------------------------------------------------ getJSON

/**
 * 1. calls fetchImplementation(url)  2. checks response.ok  3. throws for bad status
 * 4. parses JSON                     5. propagates network / JSON errors with clear types
 */
async function getJSON(url, fetchImplementation = fakeFetch, options = {}) {
  let response;
  try {
    response = await fetchImplementation(url, options);
  } catch (error) {
    if (error.name === 'AbortError') throw error; // let the caller decide (timeout)
    throw new NetworkError(url, error);
  }

  if (!response.ok) {
    throw new HttpError(url, response.status, response.statusText);
  }

  try {
    return await response.json();
  } catch (error) {
    throw new InvalidJSONError(url, error);
  }
}

// ------------------------------------------------------------ fetchWithTimeout

async function fetchWithTimeout(url, milliseconds, fetchImplementation = fakeFetch) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), milliseconds);
  try {
    return await getJSON(url, fetchImplementation, { signal: controller.signal });
  } catch (error) {
    if (error.name === 'AbortError') throw new TimeoutError(url, milliseconds);
    throw error;
  } finally {
    clearTimeout(timer); // always runs: success, HTTP error, network error or timeout
    console.log(`   [cleanup] timer cleared for ${url}`);
  }
}

// ------------------------------------------------------------ dashboard

function buildDashboard(users, courses, results) {
  const students = users.filter((user) => user.role === 'student');

  const perStudent = students.map((student) => {
    const marks = results.filter((r) => r.studentId === student.id).map((r) => r.marks);
    const average = marks.length ? marks.reduce((a, b) => a + b, 0) / marks.length : null;
    return { ...student, courses: marks.length, average: average === null ? null : Math.round(average * 100) / 100 };
  });

  const graded = perStudent.filter((s) => s.average !== null);
  const overallAverage = results.length
    ? Math.round((results.reduce((sum, r) => sum + r.marks, 0) / results.length) * 100) / 100
    : 0;

  const topStudent = graded.reduce((best, s) => (best === null || s.average > best.average ? s : best), null);

  const departmentStats = graded.reduce((acc, { department, average }) => {
    const current = acc[department] ?? { students: 0, total: 0, highest: 0, failed: 0 };
    acc[department] = {
      students: current.students + 1,
      total: current.total + average,
      highest: Math.max(current.highest, average),
      failed: current.failed + (average < 50 ? 1 : 0)
    };
    return acc;
  }, {});

  for (const stats of Object.values(departmentStats)) {
    stats.average = Math.round((stats.total / stats.students) * 100) / 100;
    delete stats.total; // our own freshly built object, safe to modify
  }

  return {
    totalStudents: students.length,
    totalCourses: courses.length,
    overallAverageMarks: overallAverage,
    highestPerformingStudent: topStudent ? { name: topStudent.name, average: topStudent.average } : null,
    failedStudents: graded.filter((s) => s.average < 50).length,
    departmentStats
  };
}

async function loadDashboard(fetchImplementation = fakeFetch) {
  // All three requests START immediately; Promise.all waits for all of them.
  const [users, courses, results] = await Promise.all([
    getJSON('/users', fetchImplementation),
    getJSON('/courses', fetchImplementation),
    getJSON('/results', fetchImplementation)
  ]);
  return buildDashboard(users, courses, results);
}

// Only for comparison: the WRONG sequential way
async function loadSequential() {
  const users = await getJSON('/users');
  const courses = await getJSON('/courses');
  const results = await getJSON('/results');
  return buildDashboard(users, courses, results);
}

function describeError(error) {
  if (error instanceof TimeoutError) return `TIMEOUT    -> ${error.message}`;
  if (error instanceof HttpError) return `HTTP ${error.status}   -> ${error.message}`;
  if (error instanceof NetworkError) return `NETWORK    -> ${error.message}`;
  if (error instanceof InvalidJSONError) return `BAD JSON   -> ${error.message}`;
  return `UNKNOWN    -> ${error.name}: ${error.message}`;
}

// ------------------------------------------------------------ main

async function main() {
  console.log('=== Concurrent dashboard (Promise.all) ===');
  let start = Date.now();
  const dashboard = await loadDashboard();
  const concurrentMs = Date.now() - start;
  console.log(dashboard);

  start = Date.now();
  await loadSequential();
  const sequentialMs = Date.now() - start;
  console.log(`\nConcurrent: ~${concurrentMs} ms  vs  sequential awaits: ~${sequentialMs} ms`);

  console.log('\n=== getJSON scenarios ===');
  const scenarios = ['/users', '/missing', '/server-error', '/network-fail', '/bad-json'];
  for (const url of scenarios) {
    try {
      const data = await getJSON(url, fakeFetch);
      console.log(`200 OK     -> ${url} returned ${Array.isArray(data) ? data.length + ' records' : 'data'}`);
    } catch (error) {
      console.log(describeError(error));
    }
  }

  console.log('\n=== Dashboard when one service fails (Promise.all rejects) ===');
  try {
    await Promise.all([getJSON('/users'), getJSON('/server-error'), getJSON('/results')]);
  } catch (error) {
    console.log('Dashboard could not load:', describeError(error));
  }

  console.log('\n=== fetchWithTimeout ===');
  const timeoutCases = [
    ['/courses', 1000, 'fast request, enough time'],
    ['/slow', 500, 'slow response, short timeout'],
    ['/slow', 3000, 'slow response, long timeout'],
    ['/missing', 1000, 'HTTP 404 within time'],
    ['/network-fail', 1000, 'network failure'],
    ['/bad-json', 1000, 'invalid JSON']
  ];
  for (const [url, ms, label] of timeoutCases) {
    console.log(`-> ${label} (${url}, ${ms} ms)`);
    try {
      const data = await fetchWithTimeout(url, ms);
      console.log('   SUCCESS:', Array.isArray(data) ? `${data.length} records` : data);
    } catch (error) {
      console.log('   ' + describeError(error));
    }
  }
}

main().catch((error) => console.error('Fatal:', error));

export { getJSON, fetchWithTimeout, fakeFetch, loadDashboard, buildDashboard };
