import { normalizeCourseCode, extractSubject } from '../utils/courseCode.js'

// Use the approved records' IDs, which may differ from their display codes.
// Only called by the subject loader: course routes never redirect back here.
export function legacyCourseRedirect(data, searchStr, paths) {
  const search = new URLSearchParams(searchStr)
  if (!search.has('course')) return null
  const values = search.getAll('course')
  const value = values.length === 1 ? values[0].trim() : ''
  const safe = value && value.length <= 300 && ![...value].some(char => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127) && !/[/\\\ufffd]/u.test(value) && value !== '.' && value !== '..'
  let course
  if (safe) {
    course = data.courses.find(item => item.id === value)
    if (!course) {
      const matches = data.courses.filter(item => normalizeCourseCode(item.code || item.id) === normalizeCourseCode(value))
      if (matches.length === 1) course = matches[0]
    }
  }
  search.delete('course')
  const path = course
    ? paths.course(data.college.id, extractSubject(course.code || course.id), course.id)
    : paths.subject
  const query = search.toString()
  return { href: path + (query ? `?${query}` : ''), statusCode: 301 }
}
