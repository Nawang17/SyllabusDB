import { generateCollegeId } from "./adminCollegeEdit.js";

export function validateCollegeRequest(name) {
  const details = { name: name.trim() };
  const errors = {};
  if (!details.name) errors.name = "Enter the college name.";
  else if (!generateCollegeId(details.name)) errors.name = "Use the full college name, including letters or numbers.";
  return { details, errors };
}

export async function createCollegeRequest(transaction, collegeRef, details, { owner, createdAt, courseRef, course, syllabusRef, syllabus }) {
  const existing = await transaction.get(collegeRef);
  if (existing.exists()) return { created: false, approved: existing.data().approved !== false };
  if (!owner) throw new Error("Could not authenticate. Please try again.");
  transaction.set(collegeRef, {
    name: details.name,
    city: "",
    state: "",
    approved: false,
    createdAt,
    approvedSyllabiTotal: 0,
    image_url: null,
    owner,
  });
  transaction.set(courseRef, course);
  transaction.set(syllabusRef, syllabus);
  return { created: true };
}
