# LedgerMind AI

LedgerMind AI helps small businesses review supplier invoices before sending approved purchase vouchers to Tally. It includes authentication, supplier management, invoice intake, AI-assisted invoice extraction and approval, TallyPrime ledger discovery, and background purchase voucher posting. The [approved blueprint](PROJECT_BLUEPRINT.md) defines the MVP.

## Start on Windows

Install Git and Docker Desktop on the new PC, then start Docker Desktop in Linux container mode. Clone the repo and run [setup.ps1](setup.ps1) from PowerShell.

```powershell
git clone https://github.com/Ghnashymsatote/LedgerMind-AI.git
Set-Location LedgerMind-AI
powershell -NoProfile -ExecutionPolicy Bypass -File .\setup.ps1 -AdminEmail admin@example.test
```

The script creates `.env` on the first run, builds and starts Compose, waits for health checks and migrations, and prints the login URL. With `-AdminEmail`, it prompts for a password and creates the first ADMIN. Omit that option when restarting with an existing account. A clone copies the source code. Users and invoices live in Docker volumes on the PC where they were created, so the new PC starts with an empty database.

Docker handles the app runtimes for startup. For host-side checks, use Node.js 24.14.0, pnpm 10.33.0, and Python 3.13.12. To start Compose manually, run the following from the repository root in PowerShell.

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
docker compose --env-file .env -f infra/docker-compose.yml up --build --wait --wait-timeout 180
docker compose --env-file .env -f infra/docker-compose.yml ps -a
```

Compose starts PostgreSQL, Redis, Next.js, Express, FastAPI, and the Tally worker. The one-shot `migrate` service applies migrations before Express and the worker start. Its expected final state is `Exited (0)`. If you change the local PostgreSQL credentials, update `DATABASE_URL` to match. An existing PostgreSQL volume retains its original credentials.

| Check | Address or command |
| --- | --- |
| Frontend | http://127.0.0.1:3000/ |
| Frontend liveness | http://127.0.0.1:3000/api/health |
| API liveness | http://127.0.0.1:3001/health |
| API database readiness | http://127.0.0.1:3001/ready |
| FastAPI liveness | `http://ai-service:8000/health` inside Compose |
| PostgreSQL and Redis | Check their healthy status in Compose |

```powershell
Invoke-RestMethod http://127.0.0.1:3000/api/health
Invoke-RestMethod http://127.0.0.1:3001/health
Invoke-RestMethod http://127.0.0.1:3001/ready
docker compose --env-file .env -f infra/docker-compose.yml exec -T ai-service python -c "from urllib.request import urlopen; print(urlopen('http://127.0.0.1:8000/health').read().decode())"
docker compose --env-file .env -f infra/docker-compose.yml exec -T postgres pg_isready -U ledgermind -d ledgermind
docker compose --env-file .env -f infra/docker-compose.yml exec -T redis redis-cli ping
docker compose --env-file .env -f infra/docker-compose.yml run --rm migrate pnpm --filter @ledgermind/database validate
docker compose --env-file .env -f infra/docker-compose.yml run --rm migrate pnpm --filter @ledgermind/database migrate:status
```

FastAPI, PostgreSQL, and Redis have no published host ports. The web and API ports are bound to localhost. `API_BASE_URL` connects Next.js to Express. Express uses `AI_SERVICE_URL` for extraction, and the Tally worker uses `REDIS_URL` for BullMQ. Local invoice intake requires no Gemini key, Tally installation, or cloud account.

Stop the services and keep the PostgreSQL volume.

```powershell
docker compose --env-file .env -f infra/docker-compose.yml down
```

## Sign in and manage suppliers

Create your first account after Compose reports that migrations have completed. In PowerShell, enter a password of at least 12 characters at the hidden prompt. Run the same block with an unused email and `OPERATOR` in place of `ADMIN` to create a read-only account.

```powershell
$oldEncoding = $OutputEncoding
try {
    $OutputEncoding = [Text.UTF8Encoding]::new($false)
    $password = Read-Host "Password for admin@example.test" -AsSecureString
    [Net.NetworkCredential]::new("", $password).Password |
        docker compose --env-file .env -f infra/docker-compose.yml exec -T api pnpm --filter @ledgermind/api user:create admin@example.test ADMIN
} finally {
    $OutputEncoding = $oldEncoding
}
```

1. Open `http://127.0.0.1:3000/login`, substituting your `WEB_PORT` if configured. Sign in with the account you created.
2. As an ADMIN, add a supplier by entering a name and Tally ledger name. Optionally enter a tax ID. Use **Edit** to change the mapping or set its status to inactive.
3. Sign out and sign in as an OPERATOR. Confirm you can view supplier records and that the write controls are absent.
4. Sign out and revisit `/suppliers`. The app sends you to the login screen.

The browser calls `/api/auth/login`, `/api/auth/logout`, `/api/auth/me`, and `/api/suppliers` through Next.js. Express checks the session and role on business requests. Write requests must supply the configured origin. Compose defaults `APP_ORIGIN` to `http://127.0.0.1:<WEB_PORT>`. If you use a different hostname or HTTPS, set `APP_ORIGIN` to the exact origin in `.env` and restart Compose. Use HTTPS outside loopback development.

Sessions expire after eight hours. Logout revokes the session in PostgreSQL. The API stores password hashes and session token digests.


## Upload and verify an invoice

1. Start or rebuild the stack using the PowerShell commands above. Compose applies the invoice migration before starting the API.
2. Sign in and use **Suppliers** to add a supplier as an ADMIN. Both ADMIN and OPERATOR accounts can use **Invoices → Upload invoice**.
3. Select a supplier and a PDF, PNG, or JPEG. The default limit is 10 MiB (10,485,760 bytes). Set `INVOICE_MAX_FILE_BYTES` in `.env` and recreate the web and API services to use a different limit. The supported configuration range is 1 byte through 50 MiB.
4. After upload, check the `UPLOADED` status, uploader, supplier, file size, and timestamp. Use **View file** or **Download file**.
5. Return to **Invoices** and search by file or supplier name. You can also filter by supplier and status and navigate through result pages.
6. Try uploading a text file renamed to `.pdf` or a file larger than the limit. Sign out and revisit the invoice detail or file URL to verify access is blocked.

After upload, Express sends the private PDF/JPEG/PNG bytes to FastAPI. The default deterministic mock provider does not read or invent document values: it supplies trusted context, flags the invoice for review, and lets the operator enter GST and financial fields while viewing the original document. Corrections include supplier/buyer GSTIN, invoice identity, HSN/SAC line items, taxable amounts, tax rates, CGST, SGST, IGST, total tax, and invoice total. Values are validated and stored as PostgreSQL decimals.

The default configuration requires no AI key:

```dotenv
EXTRACTION_PROVIDER=mock
EXTRACTION_TIMEOUT_MS=30000
GEMINI_MODEL=gemini-2.5-flash
```

To test Gemini later, set `EXTRACTION_PROVIDER=gemini` and put `GEMINI_API_KEY` only in the local `.env` or a deployment secret store, then recreate `ai-service` and `api`. Never commit the key. Gemini output remains a proposal: missing or unclear values are null and must be reviewed. A failed or timed-out request changes the invoice to `EXTRACTION_FAILED`; use **Retry extraction** after restoring the service. Successful extractions cannot be retried, preventing accidental duplicate requests.

The API keeps files in the private `invoice-files` Docker volume at `/var/lib/ledgermind/invoices`. PostgreSQL stores metadata and a random storage key. The API detects the file format from its bytes and uses the detected format for the displayed extension and response type. The normal Compose `down` command retains both data volumes. For API development outside Compose, set `INVOICE_STORAGE_DIR` to a private directory. The default is the ignored project-root `.invoice-files` directory when started through the API package scripts.

## Review and approve an invoice

1. Open an invoice in **Needs review**. Enter the invoice number, date, totals, and at least one line item, then select **Save corrections**.
2. Select **Approve invoice** and confirm the saved version. The API checks the active supplier, the matching GSTIN when the supplier has a GSTIN on file, the line and invoice totals, and duplicates against approved invoices.
3. Use **Reject invoice** to record a reason. Use **Reopen invoice** to return an approved or rejected invoice to review. Corrections made after reopening need a new approval.
4. Find the actor, decision, time, and version in **Review history**. An approval also retains a snapshot of the reviewed values in PostgreSQL.

Duplicate checks use the normalized invoice number for the selected supplier and the SHA-256 fingerprint of the original file. Monetary checks use exact decimal math. Line taxable amounts are calculated from quantity and unit price, with line tax rounded to two decimals. Use the optional after-tax discount and signed round-off fields only when the source shows those amounts separately. Approval checks that the invoice total equals taxable amount plus GST, less the after-tax discount, plus round-off. An adjusted Tally voucher requires the applicable configured ledger in `TALLY_DISCOUNT_LEDGER` or `TALLY_ROUNDING_LEDGER`. Concurrent writes to the same version return a conflict. Reload the invoice before retrying.

## Connect to TallyPrime and discover ledgers

1. Start TallyPrime on Windows, open the configured company, and enable its HTTP server on port `9000`. Keep the company loaded while using ledger discovery. The demo configuration uses `Demo Traders Pvt Ltd`.
2. Set the values below in `.env` if they differ from your setup, then rebuild and start Compose. Keep Tally's HTTP port private to the local integration environment.

   ```dotenv
   TALLY_BASE_URL=http://host.docker.internal:9000
   TALLY_COMPANY_NAME=Demo Traders Pvt Ltd
   TALLY_TIMEOUT_MS=15000
   ```

   `host.docker.internal` reaches Windows from the Docker Desktop API container. For an API process running directly on the same Windows PC, use `http://127.0.0.1:9000` in that process's environment. Inside the container, `127.0.0.1` refers to the container itself. The timeout applies to each XML export and accepts 1,000–60,000 milliseconds.
3. Sign in as an administrator, open **Settings**, and select **Test Connection**. The check exports the list of companies and verifies the configured name. It records its completion time in the response displayed on the page.
4. Open **Suppliers**, add or edit a supplier, and select **Load Tally supplier ledgers**. Choosing a ledger fills the existing mapping field. You can edit the field manually, including while Tally is offline, and save the supplier as usual.

### Tally API examples

These same-origin GET requests use the signed-in administrator's session cookie. Anonymous requests receive HTTP `401` and operators receive `403`.

```http
GET /api/tally/status
GET /api/tally/ledgers
GET /api/tally/ledgers/suppliers
```

Example status response (HTTP `200`).

```json
{
  "connected": true,
  "company": "Demo Traders Pvt Ltd",
  "checkedAt": "2026-11-29T09:00:00.000Z",
  "error": null
}
```

A failed connection check also returns HTTP `200` with `connected: false` and an `error` object containing a code and message, for example `COMPANY_NOT_FOUND`. Both ledger endpoints use the following response shape. Missing ledger fields are `null`. The supplier endpoint includes Sundry Creditors and descendants found in Tally's group export.

```json
{
  "company": "Demo Traders Pvt Ltd",
  "ledgers": [
    {
      "name": "Demo Supplier A",
      "group": "Sundry Creditors",
      "guid": "example-tally-ledger-guid",
      "gstin": null,
      "state": "Maharashtra"
    }
  ]
}
```

Ledger discovery failures include an HTTP status and a stable error code. For example, a timeout returns HTTP `504` and `{"code":"TIMEOUT","error":"TallyPrime did not respond in time."}`. An empty successful collection returns `"ledgers": []`.

### Integration walkthrough

1. The Settings card and supplier picker call LedgerMind's same-origin API. Next.js rewrites the three public application paths to Express. Express checks the session and admin role before contacting Tally.
2. The service asks the request builder for a Company export and checks the returned name. Ledger discovery then issues a company-scoped Ledger export. Supplier discovery also exports the Group hierarchy.
3. The HTTP client POSTs the XML to the configured endpoint, rejects redirects, and enforces a per-request timeout and an 8 MiB response limit.
4. The parser validates the XML envelope and application status, blocks DTDs and external entities, handles Tally's Primary marker, and normalizes ledger records. The service follows the group tree from Sundry Creditors and returns the matching ledgers.
5. The frontend displays the result. Selecting a ledger fills the existing name field. The supplier mapping is saved by the existing supplier API.

The connection check is on demand. It confirms company discovery at the time of the check. Supplier discovery uses the returned group hierarchy and the standard Sundry Creditors group name. Saved mappings are name-based, so ledger renames in Tally require updating the supplier mapping.

### Download a purchase voucher

As an admin, open an approved invoice and select **Download purchase voucher XML**. The equivalent endpoint is `GET /api/invoices/{invoiceId}/purchase-voucher`. It uses the current approval snapshot and the supplier's current Tally ledger mapping. The download works while TallyPrime is offline and leaves the invoice's approval state as-is.

The voucher uses the approved supplier invoice number and date as its reference. It credits the supplier ledger for the invoice total and debits the purchase and applicable tax ledgers. Amounts balance in exact cents. The configured company and account names must match the Tally company if the XML is later used for an import. The demo defaults are configurable in `.env`:

```dotenv
TALLY_PURCHASE_LEDGER=Purchase Account
TALLY_CGST_LEDGER=CGST
TALLY_SGST_LEDGER=SGST
TALLY_IGST_LEDGER=IGST
```

This voucher format covers accounting-only INR purchases. It includes ledger totals. Inventory lines, GST reporting metadata, bill-wise allocations, and voucher numbering rules are outside this format and need review against the destination company's settings.

### Send an approved invoice to Tally

An admin can open an approved invoice, select **Send to Tally**, and confirm. The invoice detail shows the job as queued and then displays the result from background processing. The company, ledgers, supplier reference, and approval are checked before the worker submits XML. Use a single posting path per invoice, since importing the downloaded XML manually can race the worker. The remote duplicate check relies on the voucher date, supplier, and reference being preserved in Tally.

A clear rejection can be retried after correcting the problem. If the response is lost or ambiguous, select **Check Tally** to look for the saved attempt marker in the voucher narration. For an interrupted attempt still marked pending, allow two minutes after reservation before checking. An unconfirmed lookup leaves the attempt unresolved and blocks another send. Queued jobs, completed submissions, and unresolved attempts also block reopening.

#### API and delivery flow

1. `POST /api/invoices/{invoiceId}/tally-purchase` accepts `{"action":"send","version":7}` from an admin. PostgreSQL verifies the current approval and records the job and requesting admin in a single transaction. HTTP `202` returns `{ "job": { "id": "...", "status": "QUEUED", ... } }`. Concurrent sends for the same active job return the same ID.
2. The worker's producer scans PostgreSQL for active jobs every two seconds and publishes their IDs to the `tally-purchase-sync` BullMQ queue. A temporary Redis outage leaves accepted jobs in PostgreSQL. A worker can republish those jobs after Redis reconnects or loses its queue data.
3. The consumer claims the job in PostgreSQL and passes it to the existing posting service. The service records the attempt before contacting Tally. The job ID becomes the attempt ID and appears in the voucher narration. If a resumed delivery sees that reservation, it requires verification before any further action.
4. PostgreSQL records the final attempt and job state together. `GET /api/invoices/{invoiceId}/tally-purchase` returns the latest `job` and `attempt`. The existing `{"action":"check"}` request can confirm an unresolved voucher using the attempt marker.

Job states are `QUEUED`, `PROCESSING`, `SUCCEEDED`, `FAILED`, and `NEEDS_VERIFICATION`. Failures before submission and explicit Tally rejections permit a new send after correction. Use a dedicated Redis instance or database per LedgerMind database so independent deployments do not consume each other's jobs. Keep the API and worker pointed at the same Tally company.

#### Sync Monitor

Open **Sync Monitor** in the admin sidebar to see job history across invoices. The page refreshes every five seconds and supports status filtering and pagination. Each row links to its invoice and shows job timestamps, any error, and the Tally voucher ID when available.

The **Invoices** list shows the saved total in the invoice currency. A dash indicates a missing amount. Admins also see the latest Tally outcome for the current approved version. Selecting a linked status opens that exact posting job in Sync Monitor. Older Tally attempts without a job record can still show an outcome.

`GET /api/sync-jobs` is admin-only. It accepts optional `status` and `page` parameters, returns 20 jobs per page, and lists the newest jobs first. **Check Tally** uses the existing voucher lookup. **Send again** requires confirmation and is available for the latest confirmed rejection on the current approved version. A newer job or changed posting state causes stale actions to return HTTP `409`.

Expand **Verification history** on a job to see who checked Tally, when each check ran, and whether a voucher was found, could not be confirmed, or the check failed. The history includes the voucher ID or error code when available. Checks started from either the invoice or the Sync Monitor are recorded from this migration onward.

## Run the dashboard demo

To upload a folder of sample documents, open **Invoices → Upload invoice → Bulk upload**. Choose one supplier and select up to 20 PDFs, PNGs, or JPEGs per batch. Each file has its own result and invoice link. Retry a failed upload from its row. For a connection error, check the invoice list first in case the upload finished before the browser lost the response. If a saved invoice shows **Extraction failed**, use **Retry extraction** on that invoice.

**Overview** in the sidebar shows invoice counts and recent activity. Admins also see posted invoices and invoices whose latest posting failed or needs verification. The approved count includes posted invoices. Dashboard cards link to filtered invoices or Tally job history.

Start a separate Compose project with the mock Tally override. Use ports free on your machine and dedicated demo accounts.

```powershell
$env:WEB_PORT = "3113"
$env:API_PORT = "3013"
$env:APP_ORIGIN = "http://127.0.0.1:3113"
docker compose -p ledgermind-demo --env-file .env.example -f infra/docker-compose.yml -f infra/docker-compose.mock-tally.yml up -d --build --wait
```

Create ADMIN and OPERATOR accounts with the earlier account setup instructions, using the same project and Compose file arguments. Create a supplier mapped to **LedgerMind Demo Supplier**. Upload a sample, fill in its reviewed values, approve it, and send it as an admin. An invoice number beginning with `DEMO-UNKNOWN-` saves the voucher and drops the reply. Use **Check Tally** in Sync Monitor to find the saved voucher. Mock vouchers are kept in memory for the lifetime of the mock process.

With Python dependencies installed, generate synthetic PDFs and run the extraction evaluation from the repository root.

```powershell
python apps/ai-service/evaluate_samples.py --write-samples .invoice-files/demo-samples
$env:EXTRACTION_PROVIDER = "mock"
python apps/ai-service/evaluate_samples.py
```

Use `EXTRACTION_PROVIDER=gemini` and a configured `GEMINI_API_KEY` to measure Gemini against the same labels. The mock returns blank invoice fields by design, so its scores only check the evaluation path. Three synthetic invoices provide a smoke check.

To run the browser walkthrough against the isolated mock stack, set `PLAYWRIGHT_BASE_URL=http://127.0.0.1:3113`, `PLAYWRIGHT_MOCK_TALLY=1`, and the dedicated browser account credentials described below. Run `pnpm.cmd --filter @ledgermind/web test:e2e e2e/invoices.spec.ts`.

To start Redis and the worker with Compose, run the following command from the repository root. Compose also brings up PostgreSQL and applies migrations.

```powershell
docker compose --env-file .env -f infra/docker-compose.yml up -d --build redis tally-worker
docker compose --env-file .env -f infra/docker-compose.yml logs -f tally-worker
```

For a host-side worker, set `DATABASE_URL`, `REDIS_URL`, and the `TALLY_*` variables using addresses reachable from the host. Apply migrations, then run `pnpm.cmd --filter @ledgermind/api worker:dev`. For a built API package, use `worker:start`.

## Run development checks

```powershell
pnpm.cmd install --frozen-lockfile --store-dir .pnpm-store
pnpm.cmd db:generate
pnpm.cmd lint
pnpm.cmd typecheck
pnpm.cmd test
pnpm.cmd build

python -m venv .venv
Push-Location apps/ai-service
try {
    $phasePython = "..\..\.venv\Scripts\python.exe"
    & $phasePython -m pip install -r requirements-dev.txt
    & $phasePython -m ruff check .
    & $phasePython -m mypy main.py tests
    & $phasePython -m pytest
} finally {
    Pop-Location
}
```

With the Compose stack running, install Chromium and run the browser smoke test.

```powershell
pnpm.cmd --filter @ledgermind/web exec playwright install chromium
pnpm.cmd --filter @ledgermind/web test:e2e
```

### Database and browser tests

Run the database-backed integration suite in the running API container. It creates uniquely named test rows and removes its fixtures at the end.

```powershell
docker compose --env-file .env -f infra/docker-compose.yml exec -T -e RUN_DB_TESTS=1 api pnpm --filter @ledgermind/api test
```

To exercise BullMQ delivery in the invoice integration suite, set `RUN_DB_TESTS=1` and `TALLY_TEST_REDIS_URL` to a reachable disposable Redis, then run `pnpm.cmd --filter @ledgermind/api test tests/invoices.test.ts`. Use a dedicated migrated test database with no other workers. This test starts a local mock Tally import endpoint and its own queue.

To include the supplier workflow in Playwright, set `PLAYWRIGHT_ADMIN_EMAIL` and `PLAYWRIGHT_ADMIN_PASSWORD` for a dedicated test account. The browser test creates and deactivates a supplier record in the configured database, so run it against test data. A unique name is generated unless `PLAYWRIGHT_SUPPLIER_NAME` is set. To run the operator and invoice workflows, also set `PLAYWRIGHT_OPERATOR_EMAIL` and `PLAYWRIGHT_OPERATOR_PASSWORD`. The invoice test creates a supplier and uploads a sample file. Use a disposable test database and invoice volume for browser tests. Use `PLAYWRIGHT_BASE_URL` if your web port differs from 3000.


If Compose startup fails, inspect the affected container with `docker compose --env-file .env -f infra/docker-compose.yml logs`. Check that Docker Desktop is using its Linux engine. If a port is busy, set `WEB_PORT` or `API_PORT` in `.env` and use the selected port in the URLs above. Before the browser smoke test, set `$env:PLAYWRIGHT_BASE_URL` to the frontend URL if you changed `WEB_PORT`.
