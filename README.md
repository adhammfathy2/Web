# Good Company storefront

## Run locally

Requires Node.js 22. Start the storefront and its checkout backend with:

```powershell
npm.cmd start
```

Then visit `http://127.0.0.1:3000`. Cash-on-delivery orders are validated by the
backend and saved in `data/orders.sqlite` (excluded from version control). Run
the focused backend tests with `npm.cmd test`.

If checkout reports `Forbidden` or a non-JSON response, make sure the backend is
running with `npm.cmd start` and that the browser is open at `http://127.0.0.1:3000`
(not a static preview or `index.html` opened directly).

## Order email alerts

The backend sends each new order to `adham.mfathy2@gmail.com` through Gmail
SMTP. Copy `.env.example` to `.env`, then set the sender account and its Gmail
App Password (not the normal account password). Gmail requires 2-Step
Verification to create an App Password.

```powershell
Copy-Item .env.example .env
# Edit .env with your sender email and App Password
npm.cmd start
```

Use a sender mailbox you control; the recipient is already configured. The
`.env` file is excluded from version control. Without sender credentials, orders
are still saved but no email is sent. The checkout response indicates when an
alert could not be sent.

Guest checkout collects only the email and delivery details needed to fulfill an
order. It does not collect passwords or card numbers. Visa is unavailable until
a hosted payment provider is configured; card details must be entered directly
with that provider.

This local demo has no staff order-management screen, delivery integration,
rate limiting, or production deployment security. Before accepting real orders,
deploy behind HTTPS, secure and restrict access to the order database, define
data-retention practices, and configure a payment provider's hosted checkout
if card payments are needed.

## Deploying on Render

The root `render.yaml` describes a Node web service with persistent storage for
orders. Render requires a paid web service for persistent disks; review the
current charges in Render before creating the service. This project has no Git
remote connected, so deployment is not automatic: put the project in a GitHub
repository you control, then create a Blueprint in Render from that repository.

Set `SMTP_USER` and `SMTP_PASS` as private environment variables in Render.
Never commit `.env` or paste an App Password into source control. After Render
deploys, use its HTTPS `onrender.com` address as the Instagram profile link.
