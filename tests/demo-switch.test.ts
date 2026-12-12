import assert from "node:assert/strict";
import { test } from "node:test";
import { demoAccountMatches, localDemoSwitchAllowed } from "../domain/demo-switch";
import type { Actor } from "../domain/types";

const ops: Actor = { id: "operations", name: "Call center", role: "operations" };
const stall: Actor = { id: "s1", name: "Stall", role: "stall", stall: "s1" };
const customer: Actor = { id: "demo:customer:1", name: "Customer", role: "customer", phone: "09000000001" };

test("local demo switch is disabled outside development demo or on non-loopback hosts", () => {
  for (const host of ["localhost:3000", "127.0.0.1:3000", "[::1]:3000"])
    assert.equal(localDemoSwitchAllowed(true, { host, urlHost: host, forwardedHost: host }), true);
  assert.equal(localDemoSwitchAllowed(false, { host: "localhost:3000" }), false);
  for (const host of [null, "example.com", "localhost.example.com", "192.168.1.2:3000"])
    assert.equal(localDemoSwitchAllowed(true, { host }), false);
  assert.equal(localDemoSwitchAllowed(true, { host: "localhost", forwardedHost: "test.example.com" }), false);
  assert.equal(localDemoSwitchAllowed(true, { host: "localhost", forwardedHost: "localhost, test.example.com" }), false);
  assert.equal(localDemoSwitchAllowed(true, { host: "localhost", urlHost: "test.example.com" }), false);
});

test("staff phone changes preserve demo eligibility without loosening account identity", () => {
  assert.equal(demoAccountMatches(ops, ops), true);
  assert.equal(demoAccountMatches(ops, { ...ops, phone: "09123456789" }), true);
  assert.equal(demoAccountMatches(ops, { ...ops, phone: "" }), true);
  assert.equal(demoAccountMatches(stall, { ...stall, phone: "09123456789" }), true);
  assert.equal(demoAccountMatches(ops, undefined), false);
  assert.equal(demoAccountMatches(ops, { ...ops, id: "different" }), false);
  assert.equal(demoAccountMatches(ops, { ...ops, role: "manager" }), false);
  assert.equal(demoAccountMatches(stall, { ...stall, stall: "s2" }), false);
  assert.equal(demoAccountMatches(customer, customer), true);
  assert.equal(demoAccountMatches(customer, { ...customer, phone: "09000000002" }), false);
});
