/**
 * Sanity-check the demo dataset against the documented scenario.
 * Run with: npm run verify:data
 */
import { createSeedDatabase } from '../src/data/seed'
import { readAssignmentImport } from '../src/services/assignmentImport'
import {
  buildInsights, competencyStats, completionByEvaluatorDepartment, completionStats, departmentSummaries,
  filterAssignments, formatScore, getActivePeriod, getVersionForPeriod, leaderSummaries, overallScore,
  ratingQuestions, totalRatings,
} from '../src/domain/analytics'

const db = createSeedDatabase()
const period = getActivePeriod(db)!
const version = getVersionForPeriod(db, period.id)
const questions = ratingQuestions(version)
const assignments = filterAssignments(db, { periodId: period.id })
const completion = completionStats(assignments)
const stats = competencyStats(assignments, questions)
const leaders = leaderSummaries(db, assignments, questions)
const [evaluator, superior, directReport, peer] = db.employees
const mapping = readAssignmentImport([{
  Nama: evaluator.name, Email: evaluator.email, Superior: superior.name,
  'Direct Reports 1': directReport.name, 'Peers 1': peer.name,
}], db.employees, [{ evaluatorId: evaluator.id, evaluateeId: superior.id, relationship: 'direct_report' }])
const mappedAssignments = mapping.kind === 'mapping' ? mapping.preview.assignments : []
const duplicateImport = readAssignmentImport([
  { Nama: evaluator.name, Email: evaluator.email, 'Peers 1': peer.name, 'Peers 2': peer.email },
  { Nama: ` ${evaluator.name.toUpperCase().replaceAll(' ', '  ')} `, Email: 'different@example.test' },
  { Nama: 'New Person', Email: 'first@example.test' },
  { Nama: 'new person', Email: 'second@example.test' },
], db.employees, [{ evaluatorId: evaluator.id, evaluateeId: peer.id, relationship: 'peer' }])
const duplicatePreview = duplicateImport.kind === 'mapping' ? duplicateImport.preview : undefined
const nameOnlyImport = readAssignmentImport([
  { Nama: evaluator.name, Email: evaluator.email, 'Direct Reports 1': 'Name Only', 'Direct Reports 2': 'name  only' },
], db.employees, [])
const nameOnlyPreview = nameOnlyImport.kind === 'mapping' ? nameOnlyImport.preview : undefined

const checks: Array<[string, unknown, unknown]> = [
  ['employees', db.employees.length, 48],
  ['evaluated leaders', db.employees.filter((e) => e.isLeader).length, 8],
  ['evaluators', new Set(assignments.map((a) => a.evaluatorId)).size, 40],
  ['departments', db.departments.length, 5],
  ['periods', db.periods.length, 1],
  ['submitted assessments with all 10 answers', assignments.filter((a) => a.status === 'completed' && version.questions.every((q) => a.answers[q.id] !== undefined && a.answers[q.id] !== '')).length, 60],
  ['assignments (active)', completion.total, 80],
  ['completed', completion.completed, 60],
  ['in progress', completion.inProgress, 10],
  ['not started', completion.notStarted, 10],
  ['completion rate', completion.rate, 0.75],
  ['competency ratings', totalRatings(stats), 420],
  ['unique emails', new Set(db.employees.map((e) => e.email)).size, 48],
  ['no duplicate assignments', new Set(db.assignments.map((a) => `${a.periodId}|${a.evaluatorId}|${a.evaluateeId}`)).size, db.assignments.length],
  ['the employee on the mapping row evaluates all three listed people', mappedAssignments.filter((a) => a.evaluatorEmail === evaluator.email).length, 3],
  ['mapping updates the relationship on an existing assignment', mappedAssignments.find((a) => a.evaluateeEmail === superior.email && a.updatesExisting)?.relationship, 'superior'],
  ['mapping identifies the evaluator’s direct report', mappedAssignments.find((a) => a.evaluateeEmail === directReport.email)?.relationship, 'direct_report'],
  ['mapping identifies the evaluator’s peer', mappedAssignments.find((a) => a.evaluateeEmail === peer.email)?.relationship, 'peer'],
  ['mapping does not add a second assignment for the same pair', duplicatePreview?.assignments.length, 0],
  ['mapping counts an unchanged pair once', duplicatePreview?.unchanged, 1],
  ['mapping does not create profiles with conflicting emails', duplicatePreview?.newEmployees.length, 0],
  ['mapping flags each conflicting profile row', duplicatePreview?.skipped.filter((item) => item.reason.includes('different email')).length, 3],
  ['mapping adds a name-only evaluatee once', nameOnlyPreview?.newEvaluatees.length, 1],
  ['mapping assigns the name-only evaluatee', nameOnlyPreview?.assignments[0]?.evaluateeName, 'Name Only'],
  ['name-only evaluatees do not require email', nameOnlyPreview?.assignments[0]?.evaluateeEmail, null],
]
let failed = 0
for (const [name, actual, expected] of checks) {
  const ok = actual === expected
  if (!ok) failed += 1
  console.log(`${ok ? '✓' : '✗'} ${name}: ${actual}${ok ? '' : ` (expected ${expected})`}`)
}

if (process.argv.includes('--dump')) {
  console.log('\nOverall', formatScore(overallScore(stats)))
  for (const s of stats) console.log(s.shortTitle.padEnd(20), formatScore(s.average), 'n=' + s.count, s.distribution.join('/'), 'sd', formatScore(s.stdDev))
  console.log('\nLeaders')
  for (const l of leaders) console.log(l.leader.name.padEnd(20), l.departmentName.padEnd(16), `${l.completion.completed}/${l.completion.total}`, formatScore(l.overall), l.stats.map((s) => formatScore(s.average, 1)).join(' '))
  console.log('\nDepartments (evaluatee)')
  for (const d of departmentSummaries(db, assignments, questions)) console.log(d.name.padEnd(16), formatScore(d.overall), d.stats.map((s) => formatScore(s.average, 1)).join(' '))
  console.log('\nCompletion by evaluator dept')
  for (const d of completionByEvaluatorDepartment(db, assignments)) console.log(d.name.padEnd(16), d.completed, d.inProgress, d.notStarted, d.total)
  console.log('\nInsights')
  for (const i of buildInsights(assignments, version)) console.log(`${i.title}: ${i.value}`)
  const texts = assignments.filter((a) => a.status === 'completed')
  console.log('\ntext answers', ['q1', 'q2', 'q10'].map((q) => texts.filter((a) => a.answers[q]).length).join(' / '))
}
process.exit(failed ? 1 : 0)
