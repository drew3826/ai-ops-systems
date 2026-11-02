import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toDaily, firstBuyers, traceBuyer, classifyBuyer, explainBuyer, domainOf, type WhopPayment, type BuyerContext } from '../src/sources/whop.ts';

// Fake addresses on invented, reserved-style domains.
const at = (user: string, domain: string) => `${user}@${domain}`;
const T = (iso: string) => Date.parse(iso) / 1000;
const pay = (id: string, user: string, at: string, amount: number, extra: Partial<WhopPayment> = {}): WhopPayment =>
  ({ id, status: 'paid', user, paid_at: T(at), created_at: T(at), final_amount: amount, refunded_amount: 0, refunded_at: null, ...extra });

test('new-customer cash inside 30 days counts; later renewals go to repeat', () => {
  const r = toDaily([
    pay('1', 'a', '2026-10-01T15:00:00Z', 1500),
    pay('2', 'a', '2026-10-20T15:00:00Z', 1500),  // day 19: counts
    pay('3', 'a', '2026-11-05T15:00:00Z', 1500),  // day 35: renewal
    pay('4', 'b', '2026-10-02T15:00:00Z', 3000, { status: 'open' }),
  ], '2026-10-01', '2026-11-30');
  assert.deepEqual(r.rows.map(x => [x.day, x.cash_collected, x.cash_repeat]), [['2026-10-01', 1500, 0], ['2026-10-20', 1500, 0], ['2026-11-05', 0, 1500]]);
  assert.equal(r.warnings.repeat_cash, 1500);
  assert.equal(r.warnings.new_customers, 1);
});

test('refunds: cash is net, refund logged on its own day', () => {
  const r = toDaily([pay('1', 'a', '2026-10-01T15:00:00Z', 2000, { refunded_amount: 500, refunded_at: T('2026-10-08T15:00:00Z') })], '2026-10-01', '2026-10-31');
  assert.deepEqual(r.rows, [
    { day: '2026-10-01', cash_collected: 1500, cash_repeat: 0, cash_other: 0, refunds: 0 },
    { day: '2026-10-08', cash_collected: 0, cash_repeat: 0, cash_other: 0, refunds: 500 },
  ]);
});

test('late-evening Central sale lands on its local day', () => {
  const r = toDaily([pay('1', 'a', '2026-10-02T02:30:00Z', 1000)], '2026-10-01', '2026-10-31'); // 9:30pm Oct 1 CDT
  assert.equal(r.rows[0].day, '2026-10-01');
});

test('buyers marked other go to cash_other', () => {
  const r = toDaily([pay('1', 'a', '2026-10-01T15:00:00Z', 3000), pay('2', 'b', '2026-10-01T16:00:00Z', 5000)],
    '2026-10-01', '2026-10-31', u => (u === 'a' ? 'funnel' : 'other'));
  assert.deepEqual(r.rows, [{ day: '2026-10-01', cash_collected: 3000, cash_repeat: 0, cash_other: 5000, refunds: 0 }]);
  assert.equal(r.warnings.other_cash, 5000);
});

test('trace by email, then by unique exact name', () => {
  const deals = [{ email: at('x', 'a.com'), name: 'Ann Lee' }, { email: at('y', 'b.com'), name: 'Bo  Diaz' }, { email: at('z', 'c.com'), name: 'Bo Diaz' }];
  assert.equal(traceBuyer(at('x', 'a.com'), '', deals), true);
  assert.equal(traceBuyer(at('other', 'a.com'), 'ann lee', deals), true);   // paid with another email
  assert.equal(traceBuyer(at('other', 'a.com'), 'Bo Diaz', deals), false);  // two deals share the name
  assert.equal(traceBuyer(at('other', 'a.com'), 'Cy Fox', deals), false);
});

test('firstBuyers keeps each buyer\'s first paid payment', () => {
  const b = firstBuyers([pay('2', 'a', '2026-10-05T15:00:00Z', 100), pay('1', 'a', '2026-10-01T15:00:00Z', 100, { membership: 'm1', name: 'Ann' })]);
  assert.deepEqual(b, [{ user: 'a', membership: 'm1', name: 'Ann', first_paid_day: '2026-10-01' }]);
});

test('domainOf: company domains only', () => {
  assert.equal(domainOf(at('Julia', 'Northwind.example.test')), 'northwind.example.test');
  assert.equal(domainOf('https://www.harbor.example.test/about'), 'harbor.example.test');
  assert.equal(domainOf(at('someone', 'gmail.com')), '');
});

test('repeat clients: billing identity, earlier buyer at same company, known client domain', () => {
  const ctx: BuyerContext = {
    deals: [{ email: at('new', 'fresh.com'), name: 'New Person' }, { email: at('julia', 'northwind.example.test'), name: 'Julia' }],
    earlier: [{ user: 'u1', email: at('chris', 'northwind.example.test'), first_paid_day: '2026-08-05' }],
    clients: [{ id: 'recB', domains: ['harbor.example.test'], first_order_day: '2026-07-01' },
              { id: 'recN', domains: ['brandnew.com'], first_order_day: '2026-10-10' }],
    clientOfUser: new Map([['u9', 'recB']]),
  };
  const buyer = (user: string, email: string, day = '2026-10-10') => ({ user, email, name: '', first_paid_day: day });
  assert.equal(classifyBuyer(buyer('u2', at('julia', 'northwind.example.test'), '2026-09-08'), ctx), 'repeat');  // has a deal, but Northwind already bought
  assert.equal(classifyBuyer(buyer('u9', at('x', 'gmail.com')), ctx), 'repeat');                    // Whop user linked to Harbor
  assert.equal(classifyBuyer(buyer('u3', at('mike', 'harbor.example.test')), ctx), 'repeat');                // Harbor's domain
  assert.equal(classifyBuyer(buyer('u4', at('ceo', 'brandnew.com')), ctx), 'funnel');               // client's first order is this sale
  assert.equal(classifyBuyer(buyer('u5', at('new', 'fresh.com')), ctx), 'funnel');
  assert.equal(classifyBuyer(buyer('u6', at('who', 'nowhere.com')), ctx), 'funnel');                // no sales deal, still new business
});

test('repeat by earlier buyer name or a GHL deal closed before the payment', () => {
  const ctx: BuyerContext = {
    deals: [{ email: at('old', 'client.com'), name: 'Pat Old', stage: 'DFY Closed', stageAt: '2026-07-01T00:00:00Z' },
            { email: at('fresh', 'new.com'), name: 'Fay New', stage: 'DFY Closed', stageAt: '2026-10-08T00:00:00Z' }],
    earlier: [{ user: 'u1', email: at('sam', 'gmail.com'), name: 'Sam Lee', first_paid_day: '2026-06-01' }],
    clients: [], clientOfUser: new Map(), closeStages: ['DFY Closed', 'UGC-Only Closed'],
  };
  const b = (user: string, email: string, name: string) => ({ user, email, name, first_paid_day: '2026-10-10' });
  assert.equal(explainBuyer(b('u2', at('sam.lee', 'yahoo.com'), 'Sam  Lee'), ctx).bucket, 'repeat');   // new account, same person
  assert.match(explainBuyer(b('u3', at('old', 'client.com'), 'Pat Old'), ctx).reason, /DFY Closed in GHL on 2026-07-01/);
  assert.equal(explainBuyer(b('u4', at('fresh', 'new.com'), 'Fay New'), ctx).bucket, 'funnel');       // closed for this sale
  assert.equal(explainBuyer(b('u5', at('x', 'y.com'), 'Nobody'), ctx).reason, 'new: no earlier purchase, client or deal found');
});
