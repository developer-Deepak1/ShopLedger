var test = require('node:test');
var assert = require('node:assert').strict;
var inventory = require('../lib/inventory');
var orders = require('../lib/orders');

function product(stock, reserved) {
  return { id: 1, sku: 'RICE', name: 'Rice', hsn: '1006', price: 100, stock: stock, reserved: reserved };
}

function orderLine(item, qty) {
  return { id: item.id, sku: item.sku, name: item.name, hsn: item.hsn, price: item.price, qty: qty };
}

test('CURRENT BEHAVIOUR: check accepts buying the only sellable unit', function () {
  var item = product(1, 0);

  assert.equal(inventory.getSellableStock(item), 1);
  assert.deepEqual(inventory.check([item], [orderLine(item, 1)]), { ok: true });
});

test('CURRENT BEHAVIOUR: check rejects two units when only one is sellable', function () {
  var item = product(1, 0);

  assert.deepEqual(inventory.check([item], [orderLine(item, 2)]), {
    ok: false,
    msg: 'Rice is out of stock (1 sellable available)'
  });
});

test('CURRENT BEHAVIOUR: check accepts zero units when one is sellable', function () {
  var item = product(1, 0);

  assert.deepEqual(inventory.check([item], [orderLine(item, 0)]), { ok: true });
});

test('CURRENT BEHAVIOUR: check accepts the last unit after excluding reservations', function () {
  var item = product(4, 3);

  assert.equal(inventory.getSellableStock(item), 1);
  assert.deepEqual(inventory.check([item], [orderLine(item, 1)]), { ok: true });
});

test('CURRENT BEHAVIOUR: cancelling a pending order restores physical stock', function () {
  var item = product(6, 2);
  var items = [orderLine(item, 2)];
  var db = { products: [item], orders: [] };
  var beforeOrder = { stock: item.stock, reserved: item.reserved };

  assert.deepEqual(inventory.check(db.products, items), { ok: true });
  inventory.reserve(db.products, items);
  var afterReserve = { stock: item.stock, reserved: item.reserved };

  var order = { id: 1001, status: 'pending', paymentMode: 'cash', items: items };
  db.orders.push(order);
  var result = orders.cancel(db, order.id, 'Test cancellation');
  var afterCancel = { stock: item.stock, reserved: item.reserved };

  assert.equal(result.ok, true);
  assert.equal(result.order.status, 'cancelled');
  assert.equal(result.order.cancelReason, 'Test cancellation');
  assert.deepEqual({ beforeOrder: beforeOrder, afterReserve: afterReserve, afterCancel: afterCancel }, {
    beforeOrder: { stock: 6, reserved: 2 },
    afterReserve: { stock: 4, reserved: 2 },
    afterCancel: { stock: 6, reserved: 2 }
  });
});

test('checkout can sell all sellable units and cancellation restores them exactly once', function () {
  var item = product(4, 2);
  var lines = [orderLine(item, 1), orderLine(item, 1)];
  var db = {
    products: [item],
    orders: [{ id: 1001, status: 'pending', paymentMode: 'cash', items: lines }]
  };

  var exact = inventory.check(db.products, [orderLine(item, 2)]);
  var splitExact = inventory.check(db.products, lines);
  var splitExcess = inventory.check(db.products, lines.concat(orderLine(item, 1)));

  inventory.reserve(db.products, lines);
  var afterSale = { stock: item.stock, reserved: item.reserved };
  var cancelled = orders.cancel(db, 1001);
  var afterCancel = { stock: item.stock, reserved: item.reserved };
  var retry = orders.cancel(db, 1001);

  assert.deepEqual({
    exactAccepted: exact.ok,
    splitExactAccepted: splitExact.ok,
    splitExcessAccepted: splitExcess.ok,
    afterSale: afterSale,
    cancelled: cancelled.ok,
    afterCancel: afterCancel,
    retryAccepted: retry.ok,
    afterRetry: { stock: item.stock, reserved: item.reserved }
  }, {
    exactAccepted: true,
    splitExactAccepted: true,
    splitExcessAccepted: false,
    afterSale: { stock: 2, reserved: 2 },
    cancelled: true,
    afterCancel: { stock: 4, reserved: 2 },
    retryAccepted: false,
    afterRetry: { stock: 4, reserved: 2 }
  });
});
