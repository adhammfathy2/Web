const { createServer } = require("node:http");
const { randomUUID } = require("node:crypto");
const { mkdirSync } = require("node:fs");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");
const nodemailer = require("nodemailer");

const ROOT = __dirname;
const MAX_BODY_BYTES = 16 * 1024;
const ORDER_NOTIFICATION_EMAIL = "adham.mfathy2@gmail.com";
const PRODUCTS = {
  "block-tee": { name: "The Block Tee", priceCents: 50000, stock: 25 },
  "good-hoodie": { name: "Good Days Hoodie", priceCents: 90000, stock: 15 },
  "after-hours-sweat": { name: "After Hours Sweat", priceCents: 70000, stock: 12 },
  "corner-store-tee": { name: "Corner Store Tee", priceCents: 55000, stock: 20 },
  "neighborhood-hoodie": { name: "Neighborhood Hoodie", priceCents: 85000, stock: 10 },
  "weekend-sweat": { name: "Weekend Sweat", priceCents: 75000, stock: 14 },
};
const STATIC_FILES = {
  "/": ["index.html", "text/html; charset=utf-8"],
  "/index.html": ["index.html", "text/html; charset=utf-8"],
  "/app.js": ["app.js", "text/javascript; charset=utf-8"],
  "/styles.css": ["styles.css", "text/css; charset=utf-8"],
};

function validationError(message) {
  const error = new Error(message);
  error.statusCode = 400;
  return error;
}

async function readJsonBody(request) {
  const chunks = [];
  let length = 0;
  for await (const chunk of request) {
    length += chunk.length;
    if (length > MAX_BODY_BYTES) {
      const error = new Error("Request body is too large.");
      error.statusCode = 413;
      throw error;
    }
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw validationError("Request body must be valid JSON.");
  }
}

function validateOrder(payload) {
  const allowedPayloadKeys = new Set(["items", "customer", "paymentMethod"]);
  if (
    !payload ||
    typeof payload !== "object" ||
    Array.isArray(payload) ||
    Object.keys(payload).some((key) => !allowedPayloadKeys.has(key))
  ) {
    throw validationError("Order contains unsupported fields.");
  }

  if (payload.paymentMethod !== "cash_on_delivery") {
    throw validationError("Only cash on delivery is available right now.");
  }

  const customer = payload.customer;
  const allowedCustomerKeys = new Set(["name", "email", "phone", "apartment", "address"]);
  if (
    !customer ||
    typeof customer !== "object" ||
    Array.isArray(customer) ||
    Object.keys(customer).some((key) => !allowedCustomerKeys.has(key))
  ) {
    throw validationError("Customer details are invalid.");
  }

  const fields = ["name", "email", "phone", "apartment", "address"];
  if (fields.some((field) => typeof customer[field] !== "string" || !customer[field].trim())) {
    throw validationError("Please complete all delivery details.");
  }

  const normalizedCustomer = Object.fromEntries(
    fields.map((field) => [field, customer[field].trim()]),
  );
  if (
    normalizedCustomer.name.length > 100 ||
    normalizedCustomer.email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalizedCustomer.email) ||
    normalizedCustomer.phone.length > 30 ||
    !/^[+]?[\d\s()-]{7,30}$/.test(normalizedCustomer.phone) ||
    normalizedCustomer.apartment.length > 80 ||
    normalizedCustomer.address.length > 300
  ) {
    throw validationError("Please check your contact and delivery details.");
  }

  if (!Array.isArray(payload.items) || payload.items.length === 0 || payload.items.length > 20) {
    throw validationError("Your bag is empty or contains too many items.");
  }

  const items = payload.items.map((item) => {
    if (
      !item ||
      typeof item !== "object" ||
      Array.isArray(item) ||
      Object.keys(item).some((key) => !["id", "size", "quantity"].includes(key))
    ) {
      throw validationError("One of the items in your bag is invalid.");
    }
    const product = PRODUCTS[item.id];
    if (
      !product ||
      !["S", "M", "L", "XL"].includes(item.size) ||
      !Number.isInteger(item.quantity) ||
      item.quantity < 1 ||
      item.quantity > product.stock
    ) {
      throw validationError("One of the items in your bag is no longer available.");
    }
    return {
      id: item.id,
      name: product.name,
      size: item.size,
      quantity: item.quantity,
      unitPriceCents: product.priceCents,
    };
  });

  const totalCents = items.reduce((total, item) => total + item.unitPriceCents * item.quantity, 0);
  return { customer: normalizedCustomer, items, totalCents };
}

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  response.end(JSON.stringify(payload));
}

function createNotifier(env) {
  const configuredValues = ["SMTP_USER", "SMTP_PASS"];
  const hasAnyConfiguration = configuredValues.some((key) => env[key]);
  if (!hasAnyConfiguration) return null;

  const missingValues = configuredValues.filter((key) => !env[key]);
  if (missingValues.length > 0) {
    throw new Error(`Missing email configuration: ${missingValues.join(", ")}`);
  }

  const port = Number(env.SMTP_PORT || 465);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("SMTP_PORT must be a valid port number.");
  }

  const transporter = nodemailer.createTransport({
    host: env.SMTP_HOST || "smtp.gmail.com",
    port,
    secure: env.SMTP_SECURE ? env.SMTP_SECURE === "true" : port === 465,
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
  });

  return async (order) => {
    const itemLines = order.items
      .map((item) => `- ${item.name} (${item.size}) x ${item.quantity} — EGP ${(item.unitPriceCents * item.quantity / 100).toFixed(2)}`)
      .join("\n");
    await transporter.sendMail({
      from: env.ORDER_NOTIFICATION_FROM || env.SMTP_USER,
      to: ORDER_NOTIFICATION_EMAIL,
      subject: `New Good Company order ${order.id}`,
      text: [
        `Order: ${order.id}`,
        `Date: ${order.createdAt}`,
        "",
        `Name: ${order.customer.name}`,
        `Email: ${order.customer.email}`,
        `Mobile: ${order.customer.phone}`,
        `Apartment / floor: ${order.customer.apartment}`,
        `Delivery address: ${order.customer.address}`,
        "Payment: Cash on delivery",
        "",
        "Items:",
        itemLines,
        "",
        `Total: EGP ${(order.totalCents / 100).toFixed(2)}`,
      ].join("\n"),
    });
  };
}

function createAppServer(
  databasePath = path.join(ROOT, "data", "orders.sqlite"),
  options = {},
) {
  const sendNotification =
    options.sendNotification === undefined ? createNotifier(process.env) : options.sendNotification;
  mkdirSync(path.dirname(databasePath), { recursive: true });
  const database = new DatabaseSync(databasePath);
  database.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      customer_name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL,
      apartment TEXT NOT NULL,
      address TEXT NOT NULL,
      payment_method TEXT NOT NULL CHECK (payment_method = 'cash_on_delivery'),
      items_json TEXT NOT NULL,
      total_cents INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL,
      notification_status TEXT NOT NULL DEFAULT 'pending'
    )
  `);
  const orderColumns = database.prepare("PRAGMA table_info(orders)").all();
  if (!orderColumns.some((column) => column.name === "notification_status")) {
    database.exec("ALTER TABLE orders ADD COLUMN notification_status TEXT NOT NULL DEFAULT 'pending'");
  }
  const insertOrder = database.prepare(`
    INSERT INTO orders (
      id, customer_name, email, phone, apartment, address, payment_method,
      items_json, total_cents, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const updateNotificationStatus = database.prepare(
    "UPDATE orders SET notification_status = ? WHERE id = ?",
  );

  const server = createServer(async (request, response) => {
    const pathname = new URL(request.url, "http://localhost").pathname;
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");

    if (request.method === "GET" && STATIC_FILES[pathname]) {
      const [file, contentType] = STATIC_FILES[pathname];
      response.writeHead(200, { "Content-Type": contentType });
      response.end(require("node:fs").readFileSync(path.join(ROOT, file)));
      return;
    }

    if (request.method !== "POST" || pathname !== "/api/orders") {
      response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      response.end("Not found");
      return;
    }

    if (!request.headers["content-type"]?.startsWith("application/json")) {
      sendJson(response, 415, { error: "Content-Type must be application/json." });
      return;
    }

    try {
      const payload = await readJsonBody(request);
      const order = validateOrder(payload);
      const id = randomUUID();
      const { customer, items, totalCents } = order;
      const createdAt = new Date().toISOString();
      insertOrder.run(
        id,
        customer.name,
        customer.email,
        customer.phone,
        customer.apartment,
        customer.address,
        "cash_on_delivery",
        JSON.stringify(items),
        totalCents,
        createdAt,
      );
      const notificationStatus = sendNotification ? "sent" : "not_configured";
      if (sendNotification) {
        try {
          await sendNotification({ id, customer, items, totalCents, createdAt });
        } catch (error) {
          console.error(
            `Order email notification failed for ${id} (${error.code || "SMTP error"}).`,
          );
          updateNotificationStatus.run("failed", id);
          sendJson(response, 201, {
            orderId: id,
            totalCents,
            status: "pending",
            notificationStatus: "failed",
          });
          return;
        }
      }
      updateNotificationStatus.run(notificationStatus, id);
      sendJson(response, 201, {
        orderId: id,
        totalCents,
        status: "pending",
        notificationStatus,
      });
    } catch (error) {
      const statusCode = error.statusCode || 500;
      if (statusCode === 500) console.error("Could not create checkout order:", error);
      sendJson(
        response,
        statusCode,
        { error: statusCode === 500 ? "Could not place your order. Please try again." : error.message },
      );
    }
  });

  server.on("close", () => database.close());
  return server;
}

if (require.main === module) {
  const sendNotification = createNotifier(process.env);
  if (!sendNotification) {
    console.warn("Order email alerts are disabled. Configure SMTP_HOST, SMTP_USER, and SMTP_PASS.");
  }
  const databasePath = process.env.ORDER_DB_PATH || path.join(ROOT, "data", "orders.sqlite");
  const server = createAppServer(databasePath, { sendNotification });
  const port = Number(process.env.PORT || 3000);
  const host =
    process.env.HOST || (process.env.NODE_ENV === "production" ? "0.0.0.0" : "127.0.0.1");
  server.listen(port, host, () => {
    console.log(`Good Company storefront listening on ${host}:${port}`);
  });
}

module.exports = { createAppServer };
