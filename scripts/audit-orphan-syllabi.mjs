// Read-only anonymous production audit. Select public routing fields only;
// never print credentials, syllabus contents, or private metadata.
import { loadEnv } from 'vite'
import { syllabusSubject } from '../src/utils/syllabusSubject.js'
const env = loadEnv('production', process.cwd(), 'VITE_')
if (!env.VITE_FIREBASE_PROJECT_ID || !env.VITE_FIREBASE_API_KEY) throw new Error('Production Firebase web configuration is unavailable')
const base = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(env.VITE_FIREBASE_PROJECT_ID)}/databases/(default)/documents`
async function read(path, body) {
  const url = new URL(base + path)
  url.searchParams.set('key', env.VITE_FIREBASE_API_KEY)
  if (!body) for (const field of ['code','approved']) url.searchParams.append('mask.fieldPaths',field)
  const response = await fetch(url, { method: body ? 'POST' : 'GET', ...(body ? { headers: { 'Content-Type':'application/json' }, body:JSON.stringify(body) } : {}), signal:AbortSignal.timeout(15_000) })
  if (response.status === 404 && !body) return null
  if (!response.ok) {
    const error = await response.json().catch(() => ({}))
    throw new Error(`Read-only audit unavailable: HTTP ${response.status} ${error.error?.status || ''}`)
  }
  return response.json()
}
try {
  const parents = new Map()
  const counts = { publishedSyllabiChecked:0, missingParents:0, unpublishedParents:0, parentsWithoutCode:0, affectedBySubjectFallback:0, resolvableFromAncestry:0, noAuthoritativeSubject:0 }
  let after
  let documentsScanned = 0
  let complete = false
  // Bound the audit to 1,000 published records; report whether it was exhaustive.
  while (documentsScanned < 1000) {
    const rows = await read(':runQuery', { structuredQuery: {
      select:{ fields:[{ fieldPath:'approved' }] },
      from:[{ collectionId:'syllabi', allDescendants:true }],
      where:{ fieldFilter:{ field:{ fieldPath:'approved' }, op:'EQUAL', value:{ booleanValue:true } } },
      orderBy:[{ field:{ fieldPath:'__name__' }, direction:'ASCENDING' }], limit:100,
      ...(after ? { startAt:{ values:[{ referenceValue:after }], before:false } } : {}),
    } })
    const documents = rows.flatMap(row => row.document ? [row.document] : [])
    documentsScanned += documents.length
    for (const document of documents) {
      const path = document.name.split('/documents/')[1]
      const parts = path?.split('/')
      if (parts?.length !== 6 || parts[0] !== 'colleges' || parts[2] !== 'courses' || parts[4] !== 'syllabi') continue
      counts.publishedSyllabiChecked++
      const parentPath = parts.slice(0,4).map(encodeURIComponent).join('/')
      if (!parents.has(parentPath)) parents.set(parentPath, await read('/' + parentPath))
      const parent = parents.get(parentPath)
      const approved = parent?.fields?.approved?.booleanValue === true
      const code = parent?.fields?.code?.stringValue
      if (!parent) counts.missingParents++
      else if (!approved) counts.unpublishedParents++
      else if (!code) counts.parentsWithoutCode++
      if (!approved || !code) {
        counts.affectedBySubjectFallback++
        if (syllabusSubject({ id:parts[3] })) counts.resolvableFromAncestry++
        else counts.noAuthoritativeSubject++
      }
    }
    if (documents.length < 100) { complete = true; break }
    after = documents.at(-1).name
  }
  console.log(JSON.stringify({ production:true, complete, documentsScanned, ...counts, distinctCourseParentsChecked:parents.size }))
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
