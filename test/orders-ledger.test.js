var test = require('node:test');
var assert = require('node:assert').strict;
var orders = require('../lib/orders');
var dates = require('../lib/dates');
var ledger = require('../lib/ledger');

function orderHistory() {
  return {
    orders: [
      { id: 1, date: '15/03/2022' },
      { id: 2, date: '30/01/2022' },
      { id: 3, date: '28/12/2021' }
    ]
  };
}

function customerLedger() {
  return {
    customers: [
      { id: 1, name: 'Test Customer', openingBalance: 0, totalBilled: 2432.01, totalSettled: 1200, balance: 1232.01 }
    ],
    settlements: [],
    nextSettlementId: 501
  };
}

test('CURRENT BEHAVIOUR: default order history sorts newest first', function () {
  var db = orderHistory();

  assert.deepEqual(orders.list(db).map(function (order) { return order.date; }), [
    '15/03/2022', '30/01/2022', '28/12/2021'
  ]);
});

test('CURRENT BEHAVIOUR: ISO date filters use calendar order', function () {
  var db = orderHistory();

  assert.deepEqual(orders.list(db, { from: '2022-01-01', to: '2022-02-28' })
    .map(function (order) { return order.date; }), [
    '30/01/2022'
  ]);
});

test('CURRENT BEHAVIOUR: date normalization returns ISO keys', function () {
  assert.equal(dates.normalizeDateKey(' 2022-03-15 '), '2022-03-15');
  assert.equal(dates.normalizeDateKey('30/01/2022'), '2022-01-30');
  assert.equal(dates.normalizeDateKey('2021-12-28'), '2021-12-28');
  assert.equal(dates.normalizeDateKey(''), '');
});

test('CURRENT BEHAVIOUR: numeric settlement subtracts 500 from the balance', function () {
  var db = customerLedger();
  var result = ledger.recordSettlement(db, 1, 500);

  assert.equal(result.ok, true);
  assert.equal(db.customers[0].totalSettled, 1700);
  assert.equal(db.customers[0].balance, 732.01);
  assert.equal(result.settlement.amount, 500);
  assert.deepEqual(db.settlements, [result.settlement]);
});

test('CURRENT BEHAVIOUR: numeric string settlement updates the balance numerically', function () {
  var db = customerLedger();
  var result = ledger.recordSettlement(db, 1, '500');

  assert.equal(result.ok, true);
  assert.equal(db.customers[0].totalSettled, 1700);
  assert.equal(db.customers[0].balance, 732.01);
  assert.equal(result.settlement.amount, 500);
  assert.deepEqual(db.settlements, [result.settlement]);
});

test('CURRENT BEHAVIOUR: zero and negative settlements leave the ledger unchanged', function () {
  [0, -500].forEach(function (amount) {
    var db = customerLedger();

    assert.deepEqual(ledger.recordSettlement(db, 1, amount), {
      ok: false,
      error: 'Settlement amount must be greater than zero'
    });
    assert.deepEqual(db, customerLedger());
  });
});

test('CURRENT BEHAVIOUR: non-numeric string settlement leaves the ledger unchanged', function () {
  var db = customerLedger();

  assert.deepEqual(ledger.recordSettlement(db, 1, 'abc'), {
    ok: false,
    error: 'Settlement amount must be greater than zero'
  });
  assert.deepEqual(db, customerLedger());
});

test('order history uses calendar dates and Khata accepts only positive numeric amounts', function () {
  var history = orderHistory();
  var db = customerLedger();
  var settlement = ledger.recordSettlement(db, 1, '500');
  var invalidDb = customerLedger();
  var invalid = ledger.recordSettlement(invalidDb, 1, 'abc');

  assert.deepEqual({
    newestFirst: orders.list(history).map(function (order) { return order.date; }),
    january: orders.list(history, { from: '2022-01-01', to: '2022-01-30' })
      .map(function (order) { return order.date; }),
    settlementAccepted: settlement.ok,
    totalSettled: db.customers[0].totalSettled,
    balance: db.customers[0].balance,
    invalidAccepted: invalid.ok
  }, {
    newestFirst: ['15/03/2022', '30/01/2022', '28/12/2021'],
    january: ['30/01/2022'],
    settlementAccepted: true,
    totalSettled: 1700,
    balance: 732.01,
    invalidAccepted: false
  });
  assert.deepEqual(invalidDb, customerLedger());

  history.orders.push({ id: 4, date: '15/03/2022' });
  assert.deepEqual(orders.list(history).map(function (order) { return order.id; }), [4, 1, 2, 3]);
});
