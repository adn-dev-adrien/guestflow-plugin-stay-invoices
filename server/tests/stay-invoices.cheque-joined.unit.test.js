// specs/accounting/stay-invoices.md rule 11 — the invoice of a payment by cheque is joined once the cheque is reconciled, however late it is banked.
const test = require('node:test');
const assert = require('node:assert/strict');
const { setup, day } = require('./stayInvoicesFixture');

function payByCheque(db, plannedBankDate) {
  db.prepare('UPDATE reservations SET depositPaid = 1, depositPaidDate = ? WHERE id = 10').run(day(1));
  const id = db.prepare(`INSERT INTO payment_settlements (reservationId, targetKind, targetKey, paidDate, dueCents, parts)
    VALUES (10, 'bucket', 'deposit', ?, 27400, '[{"kind":"deposit","key":"deposit","amountCents":27400}]')`).run(day(1)).lastInsertRowid;
  db.prepare("INSERT INTO payment_tenders (settlementId, position, method, amountCents, plannedBankDate) VALUES (?, 1, 'cheque', 27400, ?)").run(id, plannedBankDate);
}

test('rule 11 — a cheque: the invoice waits for its reconciliation, then is joined', async () => {
  const t = setup();
  payByCheque(t.db, day(30));
  const before = () => t.invoicing.ledgerRows({ reservationId: 10 }).rows.deposit.attachment;
  await t.invoicing.syncStay(10);
  assert.equal(t.issued.length, 1);
  assert.equal(t.calls.attachToLedger, 1);
  assert.deepEqual([before().state, before().transfer, before().cheque], ['attached', true, true]);
});

test('rule 9 — a cheque banked more than 60 days after its invoice is still watched', async () => {
  const t = setup();
  payByCheque(t.db, day(150));
  await t.invoicing.syncStay(10);
  t.state.transferState = 'pending';
  t.clock.advance(140 * 24 * 3600 * 1000);
  assert.equal((await t.invoicing.watch()).checked, 1);
  assert.equal(t.calls.attachToLedger, 2);
  t.clock.advance(80 * 24 * 3600 * 1000);
  assert.equal((await t.invoicing.watch()).checked, 0);
});
