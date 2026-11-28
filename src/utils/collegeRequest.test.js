import test from "node:test";
import assert from "node:assert/strict";
import { validateCollegeRequest, createCollegeRequest } from "./collegeRequest.js";

test("college requests require only a name and preserve its spelling", () => {
  assert.deepEqual(validateCollegeRequest("  St. John's University "), {
    details: { name: "St. John's University" }, errors: {},
  });
});

test("college requests report missing and unusable names", () => {
  assert.ok(validateCollegeRequest(" ").errors.name);
  assert.ok(validateCollegeRequest("---").errors.name);
});

test("new requests stage the college, course and syllabus in the same transaction", async () => {
  const ref = { path: "colleges/example" };
  const courseRef = { path: "colleges/example/courses/CS101" };
  const syllabusRef = { path: "colleges/example/courses/CS101/syllabi/first" };
  const course = { code: "CS101", approved: false };
  const syllabus = { professor: "Jane Smith", approved: false };
  const writes = [];
  const result = await createCollegeRequest({
    async get(target) { assert.equal(target, ref); return { exists: () => false }; },
    set(...args) { writes.push(args); },
  }, ref, { name: "Example", approved: true, owner: "wrong-owner" }, {
    owner: "requester", createdAt: "timestamp", courseRef, course, syllabusRef, syllabus,
  });
  assert.deepEqual(result, { created: true });
  assert.deepEqual(writes, [[ref, {
    name: "Example", city: "", state: "", approved: false,
    createdAt: "timestamp", approvedSyllabiTotal: 0, image_url: null, owner: "requester",
  }], [courseRef, course], [syllabusRef, syllabus]]);
});

test("duplicate requests leave pending, approved and legacy colleges untouched", async () => {
  for (const approved of [true, false, undefined]) {
    const result = await createCollegeRequest({
      async get() { return { exists: () => true, data: () => ({ approved, owner: "original-owner" }) }; },
      set() { assert.fail("Must not overwrite an existing college"); },
    }, { path: "colleges/example" }, {}, { owner: "new-owner" });
    assert.deepEqual(result, { created: false, approved: approved !== false });
  }
});

test("authentication and read failures prevent request creation", async () => {
  await assert.rejects(createCollegeRequest({
    async get() { return { exists: () => false }; },
    set() { assert.fail("Must not create a request without an owner"); },
  }, {}, {}, { owner: null }), /authenticate/);
  await assert.rejects(createCollegeRequest({
    async get() { throw new Error("Network error"); },
    set() { assert.fail("Failed reads must not write"); },
  }, {}, {}, { owner: "student" }), /Network error/);
});
