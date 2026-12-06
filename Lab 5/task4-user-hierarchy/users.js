// Task 4 - University User Hierarchy and Dynamic `this`
// Run: node task4-user-hierarchy/users.js

class Person {
  // constructor runs when we call `new Person(...)`; `this` is the new object
  constructor(name, email) {
    if (typeof name !== 'string' || name.trim() === '') {
      throw new TypeError('name must be a non-empty string');
    }
    if (typeof email !== 'string' || !email.includes('@')) {
      throw new TypeError(`invalid email: ${email}`);
    }
    this.name = name;
    this.email = email;
  }

  introduce() {
    return `Hello, I am ${this.name} (${this.email})`;
  }
}

class Student extends Person {
  constructor(name, email, rollNo, marks) {
    super(name, email); // must call super() before using `this`
    if (typeof marks !== 'number' || marks < 0 || marks > 100) {
      throw new RangeError(`marks must be between 0 and 100, got ${marks}`);
    }
    this.rollNo = rollNo;
    this.marks = marks;
  }

  getResult() {
    return this.marks >= 50 ? 'PASS' : 'FAIL';
  }

  // Override + reuse parent behaviour through super.introduce()
  introduce() {
    return `${super.introduce()}. I am a student, roll no ${this.rollNo}, result: ${this.getResult()}`;
  }
}

class FacultyMember extends Person {
  constructor(name, email, employeeId, department) {
    super(name, email);
    this.employeeId = employeeId;
    this.department = department;
  }

  introduce() {
    return `${super.introduce()}. I teach in the ${this.department} department (ID ${this.employeeId})`;
  }
}

// ---------------------------------------------------------------- Runtime polymorphism
console.log('=== Runtime polymorphism ===');
const users = [
  new Student('Ali', 'ali@au.edu.pk', 'CS-101', 82),
  new FacultyMember('Dr. Sana', 'sana@au.edu.pk', 'F-201', 'Computer Science'),
  new Student('Usman', 'usman@au.edu.pk', 'SE-102', 41),
  new FacultyMember('Mr. Bilal', 'bilal@au.edu.pk', 'F-202', 'Software Engineering'),
  new Person('Visitor', 'visitor@au.edu.pk')
];

// Same call, different method runs depending on the ACTUAL object type
users.forEach((user) => console.log(user.introduce()));

console.log('\n=== instanceof ===');
users.forEach((user) =>
  console.log(
    `${user.name.padEnd(10)} Person:${user instanceof Person}  Student:${user instanceof Student}  Faculty:${user instanceof FacultyMember}`
  )
);

// ---------------------------------------------------------------- call()
console.log('\n=== call(): guest borrows Person.prototype.introduce ===');
const guest = { name: 'Dr. Ahmed', email: 'ahmed@example.com' };
// guest is a plain object (not a Person), but call() sets `this` = guest
console.log(Person.prototype.introduce.call(guest));
console.log('guest instanceof Person:', guest instanceof Person);

// ---------------------------------------------------------------- detached method
console.log('\n=== Detached method ===');
const student = users[0];
const fn = student.introduce; // only the function is copied, NOT the object
try {
  // Class bodies run in strict mode, so a plain call fn() gets this === undefined
  console.log(fn());
} catch (error) {
  console.log(`fn() failed -> ${error.name}: ${error.message}`);
  console.log('Reason: `this` is decided by HOW a function is called. fn() has no object before the dot, so this = undefined.');
}

// ---------------------------------------------------------------- bind()
console.log('\n=== bind(): permanently fixes `this` ===');
const boundIntroduce = student.introduce.bind(student);
console.log(boundIntroduce());

// Bound method survives being passed around as a callback
const callLater = (callback) => callback();
console.log('Passed as callback:', callLater(boundIntroduce));

// bind() can also set `this` to another object of the right shape
const guestStudent = { name: 'Guest Learner', email: 'guest@example.com', rollNo: 'G-1', marks: 77, getResult: Student.prototype.getResult };
console.log('Bound to guest-shaped object:', Student.prototype.introduce.bind(guestStudent)());

// ---------------------------------------------------------------- invalid objects
console.log('\n=== Invalid objects ===');
const invalidAttempts = [
  () => new Student('Bad', 'bad@au.edu.pk', 'X-1', 150),
  () => new Person('', 'no-name@au.edu.pk'),
  () => new FacultyMember('No Email', 'not-an-email', 'F-1', 'CS')
];
invalidAttempts.forEach((attempt) => {
  try {
    attempt();
  } catch (error) {
    console.log(`${error.name}: ${error.message}`);
  }
});

console.log('\n=== Summary of concepts ===');
console.log(`
constructor / new : new creates an empty object, links its prototype, runs the constructor with this = that object
this              : decided at call time by how the function is called (obj.method() -> this = obj)
extends / super   : Student & FacultyMember inherit Person; super(...) runs the parent constructor,
                    super.introduce() reuses the parent method inside the override
overriding        : the subclasses define their own introduce()
polymorphism      : users.forEach(u => u.introduce()) picks the method of the actual object at runtime
instanceof        : checks the prototype chain (a Student is also a Person)
call()            : invokes a function once with a chosen this (guest)
bind()            : returns a new function whose this is permanently fixed
detached method   : const fn = obj.method loses its object -> this is undefined in strict mode
`);

export { Person, Student, FacultyMember };
