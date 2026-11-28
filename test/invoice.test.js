var test = require('node:test');
var assert = require('node:assert').strict;
var invoice = require('../lib/invoice');
var pricing = require('../lib/pricing');

function calculate(items, coupon) {
  var invoiceFigures = invoice.computeInvoiceFigures({ items: items, coupon: coupon });
  var checkout = pricing.computeTotals(items, coupon);

  return {
    invoice: invoiceFigures,
    checkout: {
      subtotal: checkout.subtotal,
      discount: checkout.discount,
      tax: checkout.tax,
      cgst: checkout.cgst,
      sgst: checkout.sgst,
      total: checkout.total
    }
  };
}

test('CURRENT BEHAVIOUR: #1001 mixed HSN lines use checkout slabs without stored rates', function () {
  // Order placement saves the HSN but leaves gstRate unset.
  var items = [
    { name: 'Rice', sku: 'RICE', price: 100, qty: 2, hsn: '1006' },
    { name: 'Ghee', sku: 'GHEE', price: 300, qty: 1, hsn: '0405' }
  ];
  var figures = calculate(items, '');

  assert.deepEqual(figures.invoice, {
    subtotal: 500, discount: 0, tax: 46, cgst: 23, sgst: 23, total: 546,
    rows: [
      { name: 'Rice', sku: 'RICE', hsn: '1006', qty: 2, price: 100, gstPercent: 5, line: 200, lineTax: 10 },
      { name: 'Ghee', sku: 'GHEE', hsn: '0405', qty: 1, price: 300, gstPercent: 12, line: 300, lineTax: 36 }
    ]
  });
  assert.deepEqual(figures.checkout, {
    subtotal: 500, discount: 0, tax: 46, cgst: 23, sgst: 23, total: 546
  });
});

test('CURRENT BEHAVIOUR: #1002 SAVE10 applies the discount before GST', function () {
  var items = [{ name: 'Tea', sku: 'TEA', price: 500, qty: 2, hsn: '0902' }];
  var figures = calculate(items, 'SAVE10');

  assert.deepEqual(figures.invoice, {
    subtotal: 1000, discount: 100, tax: 162, cgst: 81, sgst: 81, total: 1062,
    rows: [
      { name: 'Tea', sku: 'TEA', hsn: '0902', qty: 2, price: 500, gstPercent: 18, line: 1000, lineTax: 162 }
    ]
  });
  assert.deepEqual(figures.checkout, {
    subtotal: 1000, discount: 100, tax: 162, cgst: 81, sgst: 81, total: 1062
  });
});

test('CURRENT BEHAVIOUR: #1004 invoice SAVE10 uses the checkout cap', function () {
  var items = [{ name: 'Coffee', sku: 'COFFEE', price: 560, qty: 4, hsn: '0901' }];
  var figures = calculate(items, 'SAVE10');

  assert.deepEqual(figures.invoice, {
    subtotal: 2240, discount: 150, tax: 376.2, cgst: 188.1, sgst: 188.1, total: 2466.2,
    rows: [
      { name: 'Coffee', sku: 'COFFEE', hsn: '0901', qty: 4, price: 560, gstPercent: 18, line: 2240, lineTax: 376.2 }
    ]
  });
  assert.deepEqual(figures.checkout, {
    subtotal: 2240, discount: 150, tax: 376.2, cgst: 188.1, sgst: 188.1, total: 2466.2
  });
});

test('CURRENT BEHAVIOUR: #1008 all 18% without a coupon agrees with checkout', function () {
  var items = [
    { name: 'Tea', sku: 'TEA', price: 125, qty: 2, hsn: '0902', gstRate: 18 },
    { name: 'Coffee', sku: 'COFFEE', price: 150, qty: 1, hsn: '0901' }
  ];
  var figures = calculate(items, '');

  assert.deepEqual(figures.invoice, {
    subtotal: 400, discount: 0, tax: 72, cgst: 36, sgst: 36, total: 472,
    rows: [
      { name: 'Tea', sku: 'TEA', hsn: '0902', qty: 2, price: 125, gstPercent: 18, line: 250, lineTax: 45 },
      { name: 'Coffee', sku: 'COFFEE', hsn: '0901', qty: 1, price: 150, gstPercent: 18, line: 150, lineTax: 27 }
    ]
  });
  assert.deepEqual(figures.checkout, {
    subtotal: 400, discount: 0, tax: 72, cgst: 36, sgst: 36, total: 472
  });
});

test('invoice matches checkout for mixed GST slabs with capped SAVE10', function () {
  var items = [
    { name: 'Rice', sku: 'RICE', price: 500, qty: 2, hsn: '1006' },
    { name: 'Ghee', sku: 'GHEE', price: 620, qty: 2, hsn: '0405' }
  ];
  var figures = calculate(items, 'SAVE10');
  var expected = { subtotal: 2240, discount: 150, tax: 185.49, cgst: 92.75, sgst: 92.74, total: 2275.49 };

  assert.deepEqual(figures.checkout, expected);
  assert.deepEqual(figures.invoice, Object.assign({}, expected, {
    rows: [
      { name: 'Rice', sku: 'RICE', hsn: '1006', qty: 2, price: 500, gstPercent: 5, line: 1000, lineTax: 46.65 },
      { name: 'Ghee', sku: 'GHEE', hsn: '0405', qty: 2, price: 620, gstPercent: 12, line: 1240, lineTax: 138.84 }
    ]
  }));

  var billedOrder = Object.assign({ id: 1009, items: items, coupon: 'SAVE10' }, expected);
  var html = invoice.render(billedOrder);
  assert.match(html, /Coupon Discount \(SAVE10\)<\/td><td[^>]*>-₹150\.00<\/td>/);
  assert.match(html, /Invoice Total<\/td><td[^>]*>₹2275\.49<\/td>/);
  assert.doesNotMatch(html, /Accountant Reconciliation Notice/);

  var belowMinimum = invoice.render({
    id: 1010,
    items: [{ name: 'Rice', sku: 'RICE', price: 499, qty: 1, hsn: '1006' }],
    coupon: 'SAVE10',
    subtotal: 499,
    discount: 0,
    tax: 24.95,
    total: 523.95
  });
  assert.doesNotMatch(belowMinimum, /Coupon Discount|Accountant Reconciliation Notice/);
  assert.match(belowMinimum, /Invoice Total<\/td><td[^>]*>₹523\.95<\/td>/);
});
