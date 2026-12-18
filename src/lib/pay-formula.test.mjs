// Run: node --test --experimental-strip-types src/lib/pay-formula.test.mjs   (Node ≥ 22.6)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { computePay, DEFAULT_PAY_SETTINGS, readPaySettings, validatePaySettings } from './pay-formula.ts';

const S = { ...DEFAULT_PAY_SETTINGS, gstApplicable: true, taxApplicable: true }; // the deed's full formula
const OFF = DEFAULT_PAY_SETTINGS; // today's defaults: GST and tax switched off
const month = over => ({
  moneyReceived: 236000, gstCollected: 36000, unearnedAdvances: 0, earnedAdvances: 0,
  operatingCosts: 60000, openingReserve: 330000, partners: 2,
  avgOperatingCosts: 60000, avgNetReceipts: 200000, ...over,
});

test('worked example from the deed discussion: reserve full, stage 2', () => {
  const r = computePay(month(), S);
  assert.equal(r.netReceipts, 200000);
  assert.equal(r.basePayPaid, 50000);
  assert.equal(r.monthlyProfit, 90000);
  assert.equal(r.taxProvision, 27000);
  assert.equal(r.distributableSurplus, 63000);
  assert.equal(r.reserveTarget, 330000);
  assert.equal(r.stage, 2);
  assert.equal(r.profitSharePerPartner, 9450);
  assert.equal(r.toReserve, 22050);
  assert.equal(r.toGrowthFund, 22050);
  assert.equal(r.closingReserve, 352050);
  assert.equal(r.totalPerPartner, 34450);
});

test('stage 1: reserve below target, base pay only, all surplus to reserve', () => {
  const r = computePay(month({ openingReserve: 100000 }), S);
  assert.equal(r.stage, 1);
  assert.equal(r.profitShareTotal, 0);
  assert.equal(r.toReserve, 63000);
  assert.equal(r.toGrowthFund, 0);
  assert.equal(r.totalPerPartner, 25000);
});

test('stage 3: 40% shared, rest to growth fund once the reserve is at 6 months', () => {
  const r = computePay(month({ openingReserve: 700000 }), S);
  assert.equal(r.extendedReserveTarget, 660000);
  assert.equal(r.stage, 3);
  assert.equal(r.profitShareTotal, 25200); // 40% of 63,000
  assert.equal(r.toReserve, 0);
  assert.equal(r.toGrowthFund, 37800);
});

test('just below 6 months stays in stage 2', () => {
  assert.equal(computePay(month({ openingReserve: 650000 }), S).stage, 2);
});

test('loss month: taken from the reserve, no profit share, base pay still paid', () => {
  const r = computePay(month({ moneyReceived: 50000, gstCollected: 0, openingReserve: 352050, avgNetReceipts: 125000 }), S);
  assert.equal(r.basePayPaid, 50000);
  assert.equal(r.monthlyProfit, -60000);
  assert.equal(r.taxProvision, 0);
  assert.equal(r.profitShareTotal, 0);
  assert.equal(r.toReserve, -60000);
  assert.equal(r.closingReserve, 292050);
  assert.equal(r.withinCap, false); // 30% of 1,25,000 is 37,500 < 50,000
});

test('money runs out: base pay cut equally and flagged', () => {
  const r = computePay(month({ moneyReceived: 20000, gstCollected: 0, openingReserve: 30000, operatingCosts: 20000 }), S);
  assert.equal(r.basePayPaid, 30000);
  assert.equal(r.basePayPerPartner, 15000);
  assert.equal(r.basePayShort, true);
});

test('advances: unearned ones are removed, earned ones counted', () => {
  const r = computePay(month({ unearnedAdvances: 40000, earnedAdvances: 10000 }), S);
  assert.equal(r.netReceipts, 170000);
});

test('GST and tax switched off: GST ignored, no tax provision', () => {
  const r = computePay(month({ gstCollected: 36000 }), OFF);
  assert.equal(r.netReceipts, 236000);
  assert.equal(r.monthlyProfit, 126000);
  assert.equal(r.taxProvision, 0);
  assert.equal(r.distributableSurplus, 126000);
  assert.equal(r.profitSharePerPartner, 18900);
});

test('switches read from settings', () => {
  const s = readPaySettings([{ key: 'pay_gst_applicable', value: '1' }, { key: 'pay_tax_applicable', value: 'yes' }]);
  assert.equal(s.gstApplicable, true);
  assert.equal(s.taxApplicable, false); // unreadable value keeps the default
});

test('settings: defaults fill gaps, bad values ignored, validation', () => {
  const s = readPaySettings([{ key: 'pay_base_per_partner', value: '30000' }, { key: 'pay_tax_pct', value: 'abc' }]);
  assert.equal(s.basePayPerPartner, 30000);
  assert.equal(s.taxPct, 0.3);
  assert.equal(s.gstApplicable, false);
  assert.equal(validatePaySettings({ ...S, taxPct: 1.5 }), 'Percentages must be between 0% and 100%.');
  assert.equal(validatePaySettings({ ...S, extendedReserveMonths: 2 }), 'The extended reserve must be at least as many months as the reserve.');
  assert.equal(validatePaySettings(S), null);
});
