// Task 3 - Safe Student Profile Update Service
// Run: node task3-profile-update/profileUpdate.js

/**
 * Returns a NEW student object. The original is never modified.
 *
 * Concepts used:
 *  - object destructuring, nested destructuring, renaming, default values
 *  - object rest (...rest), spread (...obj), optional chaining (?.),
 *    nullish coalescing (??), property shorthand
 */
function updateProfile(student, update = {}) {
  if (student === null || typeof student !== 'object') {
    throw new TypeError('student must be an object');
  }
  if (update === null || typeof update !== 'object') {
    throw new TypeError('update must be an object');
  }

  // Object destructuring + object rest: pull out nested parts, keep the rest
  const { address: oldAddress = {}, contact: oldContact = {}, ...baseFields } = student;

  // Nested destructuring + renaming + default values
  const {
    address: { city: newCity, sector: newSector } = {},
    contact: newContact = {},
    ...topLevelUpdates
  } = update;

  // Nullish coalescing (??) keeps valid falsy values like 0, false, ''.
  // Only null/undefined fall back to the old value.
  const city = newCity ?? oldAddress.city;
  const sector = newSector ?? oldAddress.sector;

  return {
    ...baseFields, // spread: copy untouched fields
    ...topLevelUpdates, // spread: overwrite with provided updates (0/false/'' included)
    address: { ...oldAddress, city, sector }, // property shorthand
    contact: { ...oldContact, ...newContact } // new nested object
  };
}

/** Rest parameters: apply any number of updates one after another. */
function applyUpdates(student, ...updates) {
  return updates.reduce((current, update) => updateProfile(current, update), student);
}

/** Array destructuring demo: split a list of students into first / second / others. */
function describeStudents(students) {
  const [first, second = null, ...others] = students;
  return {
    first: first?.name ?? 'none',
    second: second?.name ?? 'none',
    remaining: others.length
  };
}

// ---------------------------------------------------------------- Demo / tests

const student = {
  id: 101,
  name: 'Ali',
  marks: 0,
  scholarship: false,
  address: { city: 'Islamabad', sector: 'F-10' },
  contact: { email: 'ali@university.edu' }
};

const update = {
  name: 'Ali Khan',
  address: { city: 'Rawalpindi' },
  contact: { phone: '03001234567' }
};

const originalSnapshot = JSON.stringify(student);
const updated = updateProfile(student, update);

console.log('=== Original ===');
console.log(student);
console.log('=== Updated ===');
console.log(updated);
console.log('Original not modified:', JSON.stringify(student) === originalSnapshot);

console.log('\n=== Field checks ===');
console.log('name changed      :', updated.name === 'Ali Khan');
console.log('city changed      :', updated.address.city === 'Rawalpindi');
console.log('sector kept       :', updated.address.sector === 'F-10');
console.log('email kept        :', updated.contact.email === 'ali@university.edu');
console.log('phone added       :', updated.contact.phone === '03001234567');
console.log('marks still 0     :', updated.marks === 0);
console.log('scholarship false :', updated.scholarship === false);

console.log('\n=== Valid falsy values are applied, not replaced by defaults ===');
const falsyUpdate = updateProfile(
  { ...student, marks: 75, scholarship: true },
  { marks: 0, scholarship: false, name: '' }
);
console.log({ marks: falsyUpdate.marks, scholarship: falsyUpdate.scholarship, name: falsyUpdate.name });

console.log('\n=== Optional chaining on missing nested data ===');
const noAddress = { id: 102, name: 'Sara' };
console.log('noAddress.address?.city ->', noAddress.address?.city);
console.log('with ?? default         ->', noAddress.address?.city ?? 'City not provided');
console.log(updateProfile(noAddress, { contact: { email: 'sara@university.edu' } }));

console.log('\n=== Empty update (boundary) ===');
const sameData = updateProfile(student, {});
console.log('Same data:', JSON.stringify(sameData) === JSON.stringify(student), '| same reference:', sameData === student);

console.log('\n=== Rest parameters: several updates ===');
console.log(applyUpdates(student, { marks: 88 }, { scholarship: true }, { address: { sector: 'G-9' } }));

console.log('\n=== Array destructuring ===');
console.log(describeStudents([student, updated, noAddress]));
console.log(describeStudents([student]));

console.log('\n=== Invalid input ===');
try {
  updateProfile(null, update);
} catch (error) {
  console.log(`${error.name}: ${error.message}`);
}

// ---------------------------------------------------------------- Reference challenge
console.log('\n=== Reference Challenge ===');
const referenceReport = [
  {
    comparison: 'student vs updated',
    equal: student === updated,
    why: 'updateProfile builds a new object literal {...}, so it lives at a different memory address'
  },
  {
    comparison: 'student.address vs updated.address',
    equal: student.address === updated.address,
    why: 'a new address object is created with {...oldAddress, city, sector}; spread copies values, not the reference'
  },
  {
    comparison: 'student.contact vs updated.contact',
    equal: student.contact === updated.contact,
    why: 'a new contact object is created with {...oldContact, ...newContact}, so the reference is different'
  }
];
console.table(referenceReport);

// Contrast: a plain shallow spread copy SHARES nested objects
const shallow = { ...student };
console.log('Shallow copy: shallow.address === student.address ->', shallow.address === student.address);
console.log('(that is why nested objects must be copied separately to avoid accidental mutation)');

export { updateProfile, applyUpdates, describeStudents };
