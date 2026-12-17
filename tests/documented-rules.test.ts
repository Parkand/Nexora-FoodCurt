import { test } from "node:test";
import assert from "node:assert/strict";
import { allocate, netCosts } from "../domain/formulas";
import { posTotals } from "../domain/stall-pos";
import { canDecide } from "../domain/rules";
import { apiActionAllowed, orderScope } from "../domain/access";

test("POS: discount before VAT, packaging taxable, delivery excluded", () => {
  assert.deepEqual(posTotals(250,20,30,10,10), {subtotal:250,deduction:20,packaging:10,vat:24,total:294});
  assert.equal(posTotals(5,0,1,0,10).total,7);
});
test("Settlement: fees cover variable first, then standby, then carry", () => {
  assert.deepEqual(netCosts(20,80,70,50),{variable:0,standby:20,carry:0});
  assert.deepEqual(netCosts(40,100,70,50),{variable:0,standby:0,carry:20});
  assert.deepEqual(netCosts(0,20,70,50),{variable:50,standby:50,carry:0});
});
test("Allocation: preserve total, resolve ties by id and reject invalid formulas", () => {
  assert.deepEqual(allocate(101,{b:1,a:1},"cost / members"),{a:51,b:50});
  assert.deepEqual(allocate(100,{a:1,b:2},"cost * units / totalUnits"),{a:33,b:67});
  assert.throws(()=>allocate(100,{a:0},"cost / totalUnits"));
  assert.throws(()=>allocate(100,{a:1,b:1},"cost"));
  assert.throws(()=>allocate(1,{},"cost"));
});
test("Order visibility and delegated decisions are separate", () => {
  const operator = {id:"op",name:"operator",role:"operations" as const};
  assert.equal(orderScope(operator.role),"all");
  assert.equal(canDecide(operator),false);
  assert.equal(canDecide({...operator,decide:true}),true);
  assert.equal(canDecide({...operator,role:"finance",decide:true}),false);
  for (const role of ["tower","hygiene"] as const) {
    assert.equal(orderScope(role),null);
    assert.equal(apiActionAllowed(role,"command"),false);
    assert.equal(apiActionAllowed(role,"notices"),true);
  }
});
