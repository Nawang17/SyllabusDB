import test from 'node:test'
import assert from 'node:assert/strict'
import { syllabusSubject } from './syllabusSubject.js'

test('approved parent code determines subject even for opaque stored IDs', () => {
  assert.equal(syllabusSubject({ id: 'opaque-id', code: 'cs-gy 9215' }), 'CS-GY')
})

test('missing parent code uses only recognizable codes in stored ancestry', () => {
  for (const [id, subject] of [['STAT 213','STAT'], ['CS-GY9215','CS-GY'], ['2D 101','2D'], ['CS101.5','CS'], ['R&D 101','R&D']]) {
    assert.equal(syllabusSubject({ id }), subject)
  }
  for (const id of ['legacy-code', 'opaque-id', '2D101', '', '..', 'CS/101', 'CS\u0000101']) {
    assert.equal(syllabusSubject({ id }), null, id)
  }
})
