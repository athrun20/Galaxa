import assert from "node:assert/strict"
import test from "node:test"
import { sectorFor } from "./sectors.ts"

const expect = [
  [1, "planets"],
  [5, "planets"],
  [6, "rocks"],
  [10, "rocks"],
  [11, "war"],
  [15, "war"],
  [16, "grave"],
  [20, "grave"],
  [21, "frost"],
  [25, "frost"],
  [26, "magma"],
  [30, "magma"],
  [31, "sun"],
  [35, "sun"],
] as const

for (const [stage, env] of expect) {
  test(`stage ${stage} is ${env}`, () => {
    assert.equal(sectorFor(stage).env, env)
  })
}

test("stage 36 does not wrap to planets", () => {
  assert.notEqual(sectorFor(36).env, "planets")
  assert.equal(sectorFor(36).env, "stars")
})
