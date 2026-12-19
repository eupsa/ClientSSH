import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Flow, FLOW_HIGH, FLOW_LOW } from '../src/main/flow.ts'

test('V25: pausa acima de HIGH e retoma só ao voltar para LOW', () => {
  const log: string[] = []
  const f = new Flow(() => log.push('pause'), () => log.push('resume'))
  f.sent(FLOW_HIGH)
  assert.deepEqual(log, [])
  f.sent(1)
  assert.deepEqual(log, ['pause'])
  f.sent(100_000) // continua pausado, sem pausar de novo
  f.acked(FLOW_HIGH + 100_001 - FLOW_LOW - 1)
  assert.deepEqual(log, ['pause'])
  f.acked(1)
  assert.deepEqual(log, ['pause', 'resume'])
})

test('V25: ack maior que o pendente não deixa contador negativo', () => {
  const f = new Flow(() => {}, () => {})
  f.sent(10)
  f.acked(1_000)
  assert.equal(f.unacked, 0)
})
