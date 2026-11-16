import { extractSubject, normalizeCourseCode } from './courseCode.js'

// Call with public parent metadata only. The ID comes from the syllabus's
// stored Firestore ancestry, not from an unverified subject URL segment.
export function syllabusSubject(course) {
  const code = typeof course?.code === 'string' ? course.code.trim() : ''
  const id = typeof course?.id === 'string' ? course.id.trim() : ''
  const value = code || id
  if (!value || value.length > 300 || /[/\\\ufffd]/u.test(value) || [...value].some(char => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127)) return null
  // An explicit approved code is authoritative. An opaque ID alone is not:
  // require a course number, with either an explicit separator or an
  // unambiguous alphabetic subject (including CS-GY9215 and CS101.5).
  if (!code && !/^(?:\S+\s+\d\S*|[A-Z&]+(?:-[A-Z&]+)*\d\S*)$/.test(normalizeCourseCode(id))) return null
  const subject = extractSubject(value)
  return subject && subject !== '.' && subject !== '..' ? subject : null
}
