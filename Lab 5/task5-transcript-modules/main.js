// main.js - caller for the transcript system
// Run: node task5-transcript-modules/main.js

import Student from './Student.js'; // default import
import { calculateGrade, calculateGPA as gpaOf } from './gradeUtils.js'; // named import + alias
import { generateReport, reportToJSON as toJSON } from './transcriptService.js';

const rawData = `
[
  {
    "id": 101,
    "name": "Ali",
    "courses": [
      { "code": "CS301", "marks": 81 },
      { "code": "CS302", "marks": 74 }
    ]
  },
  {
    "id": 102,
    "name": "Sara",
    "courses": [
      { "code": "CS301", "marks": 100 },
      { "code": "CS302", "marks": 0 },
      { "code": "CS303", "marks": 50 }
    ]
  }
]
`;

const testCases = [
  { label: 'Valid data (includes boundary marks 0 and 100)', data: rawData },
  { label: 'Malformed JSON', data: '[{ "id": 101, "name": "Ali", ' },
  { label: 'Missing student id', data: '[{ "name": "NoId", "courses": [] }]' },
  {
    label: 'Duplicate ids',
    data: '[{ "id": 1, "name": "A", "courses": [] }, { "id": 1, "name": "B", "courses": [] }]'
  },
  { label: 'Marks above 100', data: '[{ "id": 5, "name": "X", "courses": [{ "code": "CS1", "marks": 105 }] }]' },
  { label: 'Marks below 0', data: '[{ "id": 6, "name": "Y", "courses": [{ "code": "CS1", "marks": -1 }] }]' },
  { label: 'Missing course code', data: '[{ "id": 7, "name": "Z", "courses": [{ "marks": 70 }] }]' },
  { label: 'Empty input', data: '' }
];

for (const { label, data } of testCases) {
  console.log(`\n=== ${label} ===`);
  try {
    const report = generateReport(data);
    console.log('Report object:', report);
    console.log('As JSON:\n' + toJSON(report));
  } catch (error) {
    if (error instanceof RangeError) {
      console.log(`[RangeError] ${error.message}`);
    } else if (error instanceof SyntaxError) {
      console.log(`[SyntaxError] ${error.message}`);
    } else if (error instanceof TypeError) {
      console.log(`[TypeError] ${error.message}`);
    } else {
      console.log(`[Error] ${error.message}`);
    }
  } finally {
    console.log(`(finished processing: ${label})`);
  }
}

console.log('\n=== Using the modules directly ===');
const ali = new Student(201, 'Hina', [
  { code: 'FSWD', marks: 88 },
  { code: 'DB', marks: 66 }
]);
console.log(ali.toReport());
console.log('calculateGrade(79) ->', calculateGrade(79));
console.log('gpaOf([88, 66])    ->', gpaOf([88, 66]));
