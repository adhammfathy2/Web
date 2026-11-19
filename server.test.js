const assert = require("node:assert/strict");
const { mkdtempSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const path = require("node:path");
const { afterEach, beforeEach, test } = require("node:test");
const { createAppServer } = require("./server");

let server;
let directory;
let databasePath;
let baseUrl;
let notifications;

beforeEach(async () => {
  directory = mkdtempSync(path.join(tmpdir(), "good-company-test-"));
  databasePath = path.join(directory, "orders.sqlite");
  notifications = [];
  server = createAppServer(databasePath, {
    sendNotification: async (order) => notifications.push(order),
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

afterEach(async () => {
  await new Promise((resolve) => server.close(resolve));
  rmSync(directory, { recursive: true, force: true });
});

async function restartServer(sendNotification) {
  await new Promise((resolve) => server.close(resolve));
  server = createAppServer(databasePath, { sendNotification });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
}

function validOrder(overrides = {}) {
  return {
    items: [{ id: "block-tee", size: "M", quantity: 2 }],
    customer: {
      name: "Jamie Example",
      email: "jamie@example.com",
      phone: "+201001234567",
      apartment: "4B",
      address: "12 Example Street, Cairo",
    },
    paymentMethod: "cash_on_delivery",
    ...overrides,
  };
}

test("serves the storefront from the backend", async () => {
  const response = await fetch(baseUrl);
  const html = await response.text();

  assert.equal(response.status, 200);
  assert.match(html, /id="checkout-form"/);
  assert.match(html, /Cash on delivery/);
});

test("creates a COD order with a server-calculated total", async () => {
  const response = await fetch(`${baseUrl}/api/orders`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(validOrder()),
  });
  const result = await response.json();

  assert.equal(response.status, 201);
  assert.match(result.orderId, /^[0-9a-f-]{36}$/);
  assert.equal(result.totalCents, 100000);
  assert.equal(result.status, "pending");
  assert.equal(result.notificationStatus, "sent");
  assert.equal(notifications.length, 1);
  assert.equal(notifications[0].customer.email, "jamie@example.com");
});

test("keeps the order when email notification fails and reports the failure", async () => {
  await restartServer(async () => {
    const error = new Error("SMTP unavailable");
    error.code = "ECONNECTION";
    throw error;
  });
  const response = await fetch(`${baseUrl}/api/orders`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(validOrder()),
  });
  const result = await response.json();

  assert.equal(response.status, 201);
  assert.equal(result.status, "pending");
  assert.equal(result.notificationStatus, "failed");
});

test("reports when email notification is not configured", async () => {
  await restartServer(null);
  const response = await fetch(`${baseUrl}/api/orders`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(validOrder()),
  });
  const result = await response.json();

  assert.equal(response.status, 201);
  assert.equal(result.notificationStatus, "not_configured");
});

test("rejects passwords and card data instead of accepting them", async () => {
  const order = validOrder();
  order.customer.password = "not-accepted";
  order.cardNumber = "4111111111111111";
  const response = await fetch(`${baseUrl}/api/orders`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(order),
  });

  assert.equal(response.status, 400);
});

test("rejects client-supplied prices and unsupported payment methods", async () => {
  const order = validOrder();
  order.items[0].priceCents = 1;
  const response = await fetch(`${baseUrl}/api/orders`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(order),
  });
  assert.equal(response.status, 400);

  const cardResponse = await fetch(`${baseUrl}/api/orders`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(validOrder({ paymentMethod: "visa" })),
  });
  assert.equal(cardResponse.status, 400);
});
