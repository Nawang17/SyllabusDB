import assert from 'node:assert/strict'
import { installFixtures } from './ssr-fixtures.mjs'
const fixture = process.argv.includes('--live') ? null : installFixtures()
const { default: app } = await import('../dist/server/server.js')
const request = path => app.fetch(new Request(`http://localhost${path}`))
if (!fixture) {
  for (const path of process.argv.slice(2).filter(arg => arg !== '--live')) {
    const response = await request(path)
    const html = await response.text()
    console.log(JSON.stringify({ path, status: response.status, headings: [...html.matchAll(/<h[12][^>]*>(.*?)<\/h[12]>/g)].map(match => match[1].replaceAll(/<[^>]+>/g,'')), canonical: html.match(/rel="canonical"[^>]+/)?.[0], publicLinks: [...new Set([...html.matchAll(/href="(\/college\/[^"?]+)"/g)].map(match => match[1]))].slice(0,4), usefulHTML: html.includes('cp-subject') || html.includes('svp-heading') }))
    const pdf = html.match(/<iframe[^>]+src="([^"]+)"/)
    if (pdf) {
      const result = await fetch(pdf[1].replaceAll('&amp;','&'), { method: 'HEAD', signal: AbortSignal.timeout(12_000) })
      console.log(JSON.stringify({ pdfDeliveryStatus: result.status, pdfContentType: result.headers.get('content-type') }))
    }
  }
} else {
  const base = '/college/test-college/subject/CS-GY/course/CS-GY%209215'
  for (const [path,text] of [['/','Test College'],['/colleges','Test College'],['/college/test-college','CS-GY'],['/college/test-college/subject/CS-GY','Distributed Systems'],[base,'Test Professor'],[`${base}/syllabus/public`,'Test Professor'],[`${base}/syllabus/minimal`,'PDF unavailable']]) {
    const response = await request(path)
    const html = await response.text()
    assert.equal(response.status,200,path)
    const visible = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g,'')
    assert.ok(visible.includes(text), `Useful server HTML: ${path}`)
    assert.match(html,/<title>[^<]+SyllabusDB<\/title>/)
    assert.match(html,/rel="canonical"/)
    assert.equal([...html.matchAll(/rel="canonical"/g)].length, 1, `One canonical: ${path}`)
    assert.ok(html.includes(`rel="canonical" href="https://syllabusdb.com${path}"`), `Self canonical: ${path}`)
    assert.ok(!html.includes('PRIVATE_OWNER') && !html.includes('PRIVATE_STORAGE_PATH') && !html.includes('PRIVATE_PENDING'))
    console.log('SSR content + metadata:', path)
  }
  for (const path of ['/unknown-page','/college/missing',`${base}/syllabus/pending`,`${base}/syllabus/missing`]) assert.equal((await request(path)).status,404,path)
  const subject = '/college/test-college/subject/CS-GY'
  for (const path of [subject + '?course=CS-GY%209215', subject + '?course=CS-GY9215', '/college/test-alias/subject/cs-gy?course=cs-gy9215']) {
    const response = await request(path)
    assert.equal(response.status,301,path)
    const destination = response.headers.get('location')
    assert.equal(destination,base)
    assert.equal((await request(destination)).status,200,'Redirect destination loads without a loop')
    console.log('Legacy 301 -> 200:', path, '->', destination)
  }
  const retained = await request(subject + '?course=CS-GY9215&utm_source=test')
  assert.equal(retained.headers.get('location'),base + '?utm_source=test')
  for (const query of ['course=', 'course=%20', 'course=%00', 'course=..', 'course=a%2Fb', 'course=%E0%A4%A', 'course=missing', 'course=CS-GY9215&course=ART101', `course=${'a'.repeat(301)}`]) {
    const response = await request(`${subject}?${query}`)
    assert.equal(response.status,301,query)
    assert.equal(response.headers.get('location'),subject,query)
    assert.equal((await request(subject)).status,200)
  }
  const otherSubject = await request('/college/test-college/subject/2D?course=2D+101')
  assert.equal(otherSubject.status,301)
  assert.equal(otherSubject.headers.get('location'),'/college/test-college/subject/2D/course/2D%20101')
  const hunter = await request('/college/hunter-college/subject/STAT?course=STAT%20213')
  assert.equal(hunter.status,301)
  assert.equal(hunter.headers.get('location'),'/college/hunter-college/subject/STAT/course/STAT%20213')
  assert.equal((await request(hunter.headers.get('location'))).status,200)
  assert.equal((await request('/college/hunter-college/subject/STAT')).status,200)
  console.log('Hunter STAT 213: legacy 301, destination 200, clean subject 200 (fixture data).')
  const listingQueries = fixture.calls.filter(call => call.body && JSON.parse(call.body).structuredQuery.from[0].collectionId === 'colleges')
  assert.ok(listingQueries.some(call => JSON.parse(call.body).structuredQuery.startAt), 'Collection pagination must use a cursor')
  assert.ok(listingQueries.every(call => JSON.parse(call.body).structuredQuery.limit === 100))
  for (const subject of ['LEGACY','OTHER','legacy-code']) {
    const response = await request(`/college/test-college/subject/${subject}/course/legacy-code/syllabus/orphan`)
    assert.equal(response.status,404,'Opaque ancestry cannot establish a canonical subject')
    const html = await response.text()
    assert.ok(!html.includes(`rel="canonical" href="https://syllabusdb.com/college/test-college/subject/${subject}/course/legacy-code/syllabus/orphan"`), 'No self-canonical for an unknown subject')
  }
  for (const [subject, course] of [['CS-GY','CS-GY9215'], ['2D','2D 102'], ['R&D','R&D 101'], ['ART','ART102']]) {
    const canonical = `/college/test-college/subject/${encodeURIComponent(subject)}/course/${encodeURIComponent(course)}/syllabus/orphan`
    const response = await request(canonical)
    assert.equal(response.status,200,canonical)
    const html = await response.text()
    assert.equal([...html.matchAll(/rel="canonical"/g)].length,1)
    assert.ok(html.includes(`rel="canonical" href="https://syllabusdb.com${canonical.replaceAll('&','&amp;')}"`))
    assert.ok(!html.includes('PRIVATE_METADATA'))
    for (const variant of ['WRONG',subject.toLowerCase()]) {
      const wrong = `/college/test-alias/subject/${encodeURIComponent(variant)}/course/${encodeURIComponent(course)}/syllabus/orphan?utm_source=test`
      const redirect = await request(wrong)
      assert.equal(redirect.status,301,wrong)
      assert.equal(redirect.headers.get('location'),canonical + '?utm_source=test')
      assert.equal((await request(redirect.headers.get('location'))).status,200)
    }
  }
  for (const path of ['/college/hunter-college/subject/CS-GY/course/CS-GY9215/syllabus/orphan', '/college/test-college/subject/CS-GY/course/CS-GY9216/syllabus/orphan']) {
    assert.equal((await request(path)).status,404,'A syllabus ID does not establish identity in a different ancestry')
  }
  const syllabusRedirect = await request('/college/test-alias/subject/WRONG/course/CS-GY%209215/syllabus/public')
  assert.equal(syllabusRedirect.status,301)
  assert.equal(syllabusRedirect.headers.get('location'),`${base}/syllabus/public`)
  for (const course of ['opaque-parent','STAT215']) {
    const canonical = `/college/hunter-college/subject/STAT/course/${course}/syllabus/public`
    const correct = await request(canonical)
    assert.equal(correct.status,200)
    const html = await correct.text()
    assert.ok(html.includes(`rel="canonical" href="https://syllabusdb.com${canonical}"`))
    const wrong = await request(`/college/hunter-college/subject/WRONG/course/${course}/syllabus/public`)
    assert.equal(wrong.status,301)
    assert.equal(wrong.headers.get('location'),canonical)
  }
  console.log('Orphan syllabi: authoritative ancestry, 301 -> 200, unique canonicals, unknown subjects and mismatched records 404.')
  const wrongSubject = await request('/college/test-college/subject/WRONG/course/CS-GY%209215')
  assert.equal(wrongSubject.status,301)
  assert.ok(wrongSubject.headers.get('location').endsWith(base))
  for (const path of ['/uploadsyllabus','/uploadSyllabus/test-college','/settings','/admin','/signin']) {
    const response = await request(path)
    assert.equal(response.status,200,path)
    assert.match(await response.text(),/name="robots" content="noindex, follow"/)
  }
  for (const path of ['/sitemap.xml','/sitemaps/pages','/sitemaps/subjects/test-college','/sitemaps/syllabi/test-college/CS-GY%209215']) {
    const response = await request(path)
    assert.equal(response.status,200,path)
    assert.match(response.headers.get('content-type'),/xml/)
    const body = await response.text()
    assert.ok(!body.includes('/admin') && !body.includes('/signin') && !body.includes('/pending'))
    assert.ok(!body.includes('?course=') && !body.includes('?course%3D'))
    if (path === '/sitemaps/subjects/test-college') {
      assert.ok(body.includes(`<loc>https://syllabusdb.com${subject}</loc>`))
      assert.ok(body.includes(`<loc>https://syllabusdb.com${base}</loc>`))
    }
  }
  fixture.setFail(true)
  assert.equal((await request('/college/data-failure')).status,500)
  console.log('404s, permanent legacy redirects, clean subjects, single self canonicals, sitemap URLs, private field exclusion, and temporary failure status passed.')
  fixture.restore()
}
