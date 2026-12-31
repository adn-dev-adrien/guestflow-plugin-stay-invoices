// specs/accounting/platform-stay-direct-payment-invoices.md — a platform guest's direct payments (complements, notes) get their invoice, the platform's money never.
const test = require('node:test');
const assert = require('node:assert/strict');
const { setup, payDeposit, payBalance, day } = require('./stayInvoicesFixture');

const NOTE = (paidDate, extra = {}) => JSON.stringify([{ id: 1, paidDate, paidCash: 0, total: 80, lines: [], ...extra }]);
function payExtras(db, { note = day(3), endOfStay = day(4) } = {}) {
  db.prepare('UPDATE reservations SET complementAmount = 25, complementPaid = 1, complementPaidDate = ?, endOfStayComplementAmount = 122, endOfStayComplementPaid = 1, endOfStayComplementPaidDate = ?, midStaySettledNotes = ? WHERE id = 10')
    .run(day(2), endOfStay, NOTE(note));
}
const rowsOf = (t) => t.model.activeFor(10).map((r) => [r.ledgerKey, r.kind, r.amountCents]).sort();

test('rules 1, 2, 5 — complements and notes are invoiced, each alone; the acompte and the solde of the platform never', async () => {
  const t = setup({ platform: 'Airbnb' });
  payDeposit(t.db); payBalance(t.db); payExtras(t.db);
  await t.invoicing.syncStay(10);
  assert.deepEqual(rowsOf(t), [['complement', 'full', 2500], ['endOfStayComplement', 'full', 12200], ['note-1', 'full', 8000]]);
  const headers = t.issued.map((r) => r.header);
  assert.ok(headers.some((h) => h.startsWith('Facture · Note de séjour · Séjour 202610002')), headers.join('\n'));
  assert.ok(t.issued.every((r) => r.items.every((i) => !i.description.includes('Total du séjour'))));
  const cleaning = t.issued.find((r) => r.expectedTotalCents === 12200);
  assert.deepEqual(cleaning.items.map((i) => [i.title, i.amountCents]), [['Options', 12200]], 'never billed as nights: the platform sold those');
  assert.deepEqual(Object.keys(t.invoicing.ledgerRows({ reservationId: 10 }).rows).sort(), ['complement', 'endOfStayComplement', 'note-1']);
});

test('rules 3, 4 — the caisse interne and a payment before the start date get none', async () => {
  const t = setup({ platform: 'Booking' });
  payExtras(t.db, { note: day(-1) });
  t.db.prepare('UPDATE reservations SET complementPaidCash = 1, endOfStayComplementPaid = 0, endOfStayComplementPaidDate = NULL WHERE id = 10').run();
  await t.invoicing.syncStay(10);
  assert.equal(t.issued.length, 0);
});

test('rule 10 — an undone complement cancels its invoice', async () => {
  const t = setup({ platform: 'Airbnb' });
  payExtras(t.db);
  await t.invoicing.syncStay(10);
  t.db.prepare('UPDATE reservations SET endOfStayComplementPaid = 0, endOfStayComplementPaidDate = NULL WHERE id = 10').run();
  await t.invoicing.syncStay(10);
  assert.equal(t.cancelled.length, 1);
  assert.deepEqual(rowsOf(t).map(([key]) => key), ['complement', 'note-1']);
});

test('a direct stay moved to a platform keeps the invoice already issued on its acompte, and does not mail it', async () => {
  const t = setup({ mailAuto: true });
  payDeposit(t.db);
  await t.invoicing.syncStay(10);
  t.db.prepare("UPDATE reservations SET platform = 'Airbnb' WHERE id = 10").run();
  await t.invoicing.syncStay(10);
  t.clock.advance(3600 * 1000);
  await t.invoicing.watch();
  assert.equal(t.mailed.length, 0);
  assert.equal(t.cancelled.length, 0);
  assert.equal(t.model.activeOf(10, 'deposit').state, 'issued');
});

test('rule 9 — mailed when the guest has an address, never without one', async () => {
  for (const [email, sent] of [['camille@example.fr', 3], ['', 0]]) {
    const t = setup({ platform: 'Airbnb', mailAuto: true, client: { firstName: 'Camille', lastName: 'Test', email } });
    payExtras(t.db);
    await t.invoicing.syncStay(10); // eslint-disable-line no-await-in-loop
    t.clock.advance(3600 * 1000);
    await t.invoicing.watch(); // eslint-disable-line no-await-in-loop
    assert.equal(t.mailed.length, sent);
  }
});
