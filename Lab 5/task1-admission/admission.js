// Task 1 - Admission Decision and Data Sanitization Engine
// Run: node task1-admission/admission.js

const SUPPORTED_PROGRAMS = ['BSCS', 'BSSE', 'BSAI', 'BSDS'];
const MIN_AGE = 17;
const MAX_AGE = 30;
const SELECTION_MERIT = 80; // eligible + merit >= 80 + fee paid  -> SELECTED

const WEIGHTS = { matric: 0.2, intermediate: 0.3, entryTest: 0.5 };

const STATUS = {
  SELECTED: 'SELECTED',
  WAITING: 'WAITING',
  REJECTED: 'REJECTED',
  INVALID: 'INVALID DATA'
};

/**
 * Explicitly converts a form value to a number.
 * Returns { value, error }. Empty strings, null and undefined are "missing"
 * (Number('') would silently give 0, which is why we check first).
 */
function toNumber(rawValue, fieldName) {
  if (rawValue === undefined || rawValue === null || String(rawValue).trim() === '') {
    return { value: null, error: `${fieldName} is missing` };
  }
  const value = Number(rawValue); // explicit conversion
  if (Number.isNaN(value) || !Number.isFinite(value)) {
    return { value: null, error: `${fieldName} "${rawValue}" is not a valid number` };
  }
  return { value, error: null };
}

/** Converts 'true' / 'false' (string or boolean) to a real boolean. */
function toBoolean(rawValue) {
  if (rawValue === true || rawValue === false) return { value: rawValue, error: null };
  const text = String(rawValue ?? '').trim().toLowerCase();
  switch (text) {
    case 'true':
    case 'yes':
    case '1':
      return { value: true, error: null };
    case 'false':
    case 'no':
    case '0':
      return { value: false, error: null };
    default:
      return { value: null, error: `feePaid "${rawValue}" is not a valid boolean` };
  }
}

function isInRange(value, min, max) {
  return value >= min && value <= max;
}

/** Validates and sanitizes one applicant. Never mutates the input. */
function sanitizeApplicant(applicant) {
  const errors = [];

  // Guard clause: input must be an object
  if (applicant === null || typeof applicant !== 'object' || Array.isArray(applicant)) {
    return { clean: null, errors: ['Applicant record is not an object'] };
  }

  const id = typeof applicant.id === 'string' ? applicant.id.trim() : '';
  const name = typeof applicant.name === 'string' ? applicant.name.trim() : '';
  if (!id) errors.push('id is missing');
  if (!name) errors.push('name is missing');

  const age = toNumber(applicant.age, 'age');
  const matric = toNumber(applicant.matricMarks, 'matricMarks');
  const intermediate = toNumber(applicant.intermediateMarks, 'intermediateMarks');
  const entryTest = toNumber(applicant.entryTest, 'entryTest');
  const feePaid = toBoolean(applicant.feePaid);

  [age, matric, intermediate, entryTest, feePaid].forEach((field) => {
    if (field.error) errors.push(field.error);
  });

  if (age.error === null && !isInRange(age.value, MIN_AGE, MAX_AGE)) {
    errors.push(`age ${age.value} must be between ${MIN_AGE} and ${MAX_AGE}`);
  }

  const marks = [
    ['matricMarks', matric],
    ['intermediateMarks', intermediate],
    ['entryTest', entryTest]
  ];
  for (const [fieldName, field] of marks) {
    if (field.error === null && !isInRange(field.value, 0, 100)) {
      errors.push(`${fieldName} ${field.value} must be between 0 and 100`);
    }
  }

  const program = typeof applicant.program === 'string' ? applicant.program.trim().toUpperCase() : '';
  if (!program) {
    errors.push('program is missing');
  } else if (!SUPPORTED_PROGRAMS.includes(program)) {
    errors.push(`program "${program}" is not supported`);
  }

  const clean = {
    id,
    name,
    age: age.value,
    matricMarks: matric.value,
    intermediateMarks: intermediate.value,
    entryTest: entryTest.value,
    program,
    feePaid: feePaid.value
  };

  return { clean, errors };
}

function calculateMerit(matric, intermediate, entryTest) {
  const merit =
    matric * WEIGHTS.matric + intermediate * WEIGHTS.intermediate + entryTest * WEIGHTS.entryTest;
  return Math.round(merit * 100) / 100; // 2 decimal places
}

/**
 * Decision rules
 *  - INVALID DATA : any validation error
 *  - REJECTED     : not eligible (merit < 70 OR entry test < 60 OR intermediate < 60)
 *  - SELECTED     : eligible AND merit >= 80 AND fee paid
 *  - WAITING      : eligible but merit is 70-79.99, or fee not yet paid
 */
function decideStatus(clean, merit) {
  const isEligible = merit >= 70 && clean.entryTest >= 60 && clean.intermediateMarks >= 60;
  if (!isEligible) return STATUS.REJECTED;
  return merit >= SELECTION_MERIT && clean.feePaid ? STATUS.SELECTED : STATUS.WAITING;
}

function reasonFor(status, clean, merit) {
  switch (status) {
    case STATUS.SELECTED:
      return 'Eligible with high merit and fee paid';
    case STATUS.WAITING:
      return clean.feePaid ? `Eligible, merit ${merit} below ${SELECTION_MERIT}` : 'Eligible, but fee not paid';
    case STATUS.REJECTED: {
      const reasons = [];
      if (merit < 70) reasons.push('merit < 70');
      if (clean.entryTest < 60) reasons.push('entry test < 60');
      if (clean.intermediateMarks < 60) reasons.push('intermediate < 60');
      return `Not eligible: ${reasons.join(', ')}`;
    }
    default:
      return 'Unknown';
  }
}

/** Processes one applicant -> result object. */
function processApplicant(applicant) {
  const { clean, errors } = sanitizeApplicant(applicant);

  // Guard clause: never calculate merit for invalid data
  if (errors.length > 0) {
    return {
      id: clean?.id || 'UNKNOWN',
      name: clean?.name || 'UNKNOWN',
      program: clean?.program || 'UNKNOWN',
      merit: null,
      status: STATUS.INVALID,
      errors
    };
  }

  const merit = calculateMerit(clean.matricMarks, clean.intermediateMarks, clean.entryTest);
  const status = decideStatus(clean, merit);
  return {
    id: clean.id,
    name: clean.name,
    program: clean.program,
    merit,
    status,
    reason: reasonFor(status, clean, merit),
    errors: []
  };
}

function processApplicants(applicants) {
  if (!Array.isArray(applicants)) {
    throw new TypeError('applicants must be an array');
  }
  const results = [];
  for (const applicant of applicants) {
    results.push(processApplicant(applicant));
  }
  return results;
}

/** Builds the final admission summary. */
function buildSummary(results) {
  let validCount = 0;
  let invalidCount = 0;
  let meritTotal = 0;
  let highest = null;
  let lowestMerit = null;
  const programCounts = {};
  const statusCounts = {};

  for (const result of results) {
    programCounts[result.program] = (programCounts[result.program] ?? 0) + 1;
    statusCounts[result.status] = (statusCounts[result.status] ?? 0) + 1;

    if (result.status === STATUS.INVALID) {
      invalidCount++;
      continue;
    }

    validCount++;
    meritTotal += result.merit;
    if (highest === null || result.merit > highest.merit) {
      highest = { id: result.id, name: result.name, merit: result.merit };
    }
    lowestMerit = lowestMerit === null ? result.merit : Math.min(lowestMerit, result.merit);
  }

  return {
    totalApplicants: results.length,
    validApplicants: validCount,
    invalidApplicants: invalidCount,
    highestMeritApplicant: highest,
    lowestMerit,
    averageMerit: validCount > 0 ? Math.round((meritTotal / validCount) * 100) / 100 : null,
    applicantsPerProgram: programCounts,
    statusBreakdown: statusCounts
  };
}

// ---------------------------------------------------------------- Demo / tests

const applicants = [
  { id: 'A101', name: 'Sara Khan', age: '19', matricMarks: '91', intermediateMarks: '87', entryTest: '78', program: 'BSCS', feePaid: 'true' },
  { id: 'A102', name: 'Ahmed Ali', age: 'twenty', matricMarks: '88', intermediateMarks: '', entryTest: '72', program: 'BSSE', feePaid: 'false' },
  { id: 'A103', name: 'Hassan', age: '18', matricMarks: '76', intermediateMarks: '83', entryTest: '91', program: 'BSAI', feePaid: 'true' }
];

const extraTestCases = [
  // Boundary: age 17, merit exactly 70, entry 60, inter 60 -> eligible -> WAITING
  { id: 'B201', name: 'Boundary Low', age: '17', matricMarks: '100', intermediateMarks: '60', entryTest: '64', program: 'BSCS', feePaid: 'true' },
  // Boundary: age 30, all 100 -> SELECTED
  { id: 'B202', name: 'Boundary High', age: '30', matricMarks: '100', intermediateMarks: '100', entryTest: '100', program: 'bsse', feePaid: 'true' },
  // Eligible high merit but fee not paid -> WAITING
  { id: 'B203', name: 'Fee Pending', age: '21', matricMarks: '90', intermediateMarks: '90', entryTest: '90', program: 'BSAI', feePaid: 'false' },
  // Merit OK-ish but entry test below 60 -> REJECTED
  { id: 'B204', name: 'Low Entry', age: '20', matricMarks: '95', intermediateMarks: '95', entryTest: '55', program: 'BSCS', feePaid: 'true' },
  // Invalid: age 31, marks 105, unsupported program, feePaid garbage
  { id: 'C301', name: 'Bad Data', age: '31', matricMarks: '105', intermediateMarks: '-5', entryTest: '70', program: 'MBBS', feePaid: 'maybe' },
  // Invalid: not even an object
  null
];

const allApplicants = [...applicants, ...extraTestCases];
const snapshot = JSON.stringify(allApplicants);

const results = processApplicants(allApplicants);
console.log('=== Admission Results ===');
console.table(results.map(({ id, name, program, merit, status }) => ({ id, name, program, merit, status })));
results
  .filter((r) => r.status === STATUS.INVALID)
  .forEach((r) => console.log(`${r.id} errors ->`, r.errors.join('; ')));

console.log('\n=== Summary ===');
console.log(buildSummary(results));

console.log('\nSource data unchanged:', snapshot === JSON.stringify(allApplicants));

try {
  processApplicants('not an array');
} catch (error) {
  console.log(`Invalid input handled -> ${error.name}: ${error.message}`);
}

// Scope demo: block-scoped let/const vs function-scoped var
function scopeDemo() {
  if (true) {
    var functionScoped = 'var leaks out of the block';
    let blockScoped = 'let stays inside the block';
    console.log('\nInside block:', blockScoped);
  }
  console.log('Outside block:', functionScoped, '| typeof blockScoped =', typeof blockScoped);
}
scopeDemo();

// Truthy / falsy demo - why we do not use `if (!value)` for marks
console.log('\nTruthy/falsy: Boolean("0") =', Boolean('0'), '| Boolean(0) =', Boolean(0), '| Number("") =', Number(''));

export { processApplicant, processApplicants, buildSummary, calculateMerit, STATUS };
