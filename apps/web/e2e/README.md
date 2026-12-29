# End-to-end tests against local Work Pulse

CSRF, cookie and session behaviour can only be proven against real Rails (architecture §8). This suite runs
the app in a browser against a **local** Work Pulse that uses a **separate database of synthetic accounts**.

**Never** point it at production, and never at `work_pulse_development`: on this machine that database holds
what looks like a copy of production data.

## One-time setup

From the Work Pulse checkout. This changes no Work Pulse file, runs no migration, and does not touch
`work_pulse_development` or `work_pulse_test`.

```sh
cd ~/RubymineProjects/WorkPulse
export DB_NAME=work_pulse_3asb_e2e SOLID_QUEUE_IN_PUMA=false RAILS_ENV=development
WEB=~/RubymineProjects/3asb-web/apps/web/e2e/work-pulse
CREDS=~/.config/3asb/e2e-credentials.json   # outside both repositories

createdb -h 127.0.0.1 -U postgres work_pulse_3asb_e2e
bin/rails runner $WEB/load_schema.rb               # loads the existing db/schema.rb into the new, empty database
mkdir -p ~/.config/3asb && bin/rails runner $WEB/seed_synthetic.rb $CREDS
```

- Both scripts refuse to run unless they are connected to `work_pulse_3asb_e2e` in development.
- `load_schema.rb` is used instead of `bin/rails db:schema:load`, because in development that task also reloads
  the test database.
- `seed_synthetic.rb` creates one business, two branches and five users on `@example.test`:

| Account | Purpose |
|---|---|
| `owner` | The business owner (holds every permission) |
| `staff` | No Permission Role: `access.permissions` is empty |
| `branches` | A role with only `manage_branches` |
| `auth-ar`, `auth-en` | Used only by the sign-in suite, one per language |

## Run

```sh
# Terminal 1: an isolated Work Pulse on the E2E database, on its own port (the job runner off,
# so nothing runs in the background). Never port 3000: that is the developer's own server.
cd ~/RubymineProjects/WorkPulse
DB_NAME=work_pulse_3asb_e2e SOLID_QUEUE_IN_PUMA=false bin/rails server -b 127.0.0.1 -p 3001 -P tmp/pids/e2e-3001.pid

# Terminal 2: the suite. Playwright starts its own Vite dev server on port 5174 (never an existing
# one; set E2E_VITE_PORT when 5174 is taken, 5173 is refused), which proxies /api to
# E2E_WORK_PULSE_ORIGIN (default http://127.0.0.1:3001; port 3000 is refused).
cd ~/RubymineProjects/3asb-web
E2E_CREDENTIALS_JSON="$(cat ~/.config/3asb/e2e-credentials.json)" npm run e2e
```

- **Guard.** `auth.setup.ts` stops the run unless `/me` names the synthetic business, `3asb E2E Synthetic Co.`.
- **Data it changes.** The phone sign-in test gives the `auth-en` account the synthetic number `01012340013`
  through the owner's `updateEmployee`. It is synthetic data in the E2E database only.

- **Screenshots** go to `apps/web/test-results/screenshots/`, or to `E2E_SCREENSHOT_DIR` if set.
- **Rate limit.** Work Pulse allows 10 logins per 5 minutes per login.
  - The suite signs each shared account in once (`auth.setup.ts`), and the sign-in tests use their own accounts.
  - Running the whole suite twice within 5 minutes hits the limit. Restarting Rails clears it, because the
    development cache is in memory.
- **Saved sessions** are written to `e2e/.auth/`, which is gitignored.

### One-time-code status (`otp-status.spec.ts`)

Skipped unless `E2E_WORK_PULSE_DIR` names the Work Pulse checkout that serves the E2E database: the spec
seeds synthetic challenges there with `bin/rails runner` (`work-pulse/seed_otp_challenges.rb`, which refuses
any database but `work_pulse_3asb_e2e`) and moves their delivery state with `psql`.

- **Why the start is answered by the test.** Development cannot switch an OTP flow on (the fake messaging
  adapter is live only in Rails' test environment), so `POST /registration_requests` is answered with the body
  real Rails gives for a seeded challenge. Link resolve, every status read, verify and resend are real.
- **Encryption keys.** Challenges encrypt their destination, so Rails (Terminal 1) and the suite both need the
  same throwaway `ACTIVE_RECORD_ENCRYPTION_*` keys, kept outside the repository, for example in
  `~/.config/3asb/e2e-encryption.env` (`source` it in both terminals). Never reuse real keys.
- **Rate limit.** Work Pulse allows 60 status reads per 15 minutes per IP. Run the 2-minute test on its own,
  after restarting Rails:

```bash
cd ~/RubymineProjects/3asb-web/apps/web
source ~/.config/3asb/e2e-encryption.env
export E2E_WORK_PULSE_DIR=~/RubymineProjects/WorkPulse E2E_CREDENTIALS_JSON="$(cat ~/.config/3asb/e2e-credentials.json)"
npx playwright test --grep-invert @long                         # the whole suite but the 2-minute test
# restart Terminal 1, then:
npx playwright test e2e/otp-status.spec.ts --grep @long
```

## Clean up

```sh
dropdb -h 127.0.0.1 -U postgres work_pulse_3asb_e2e && rm ~/.config/3asb/e2e-credentials.json
```

### Phone sign-in (`phone-sign-in.spec.ts`, Playwright project `phone`)

Phone sign-in cannot run against the development server above: it needs migration M-P1, and its fake message adapter
is live only in Rails' **test** environment (Work Pulse decision CG-011-D5). It therefore uses its **own disposable
PostgreSQL server** (never the shared one on port 5432, never `work_pulse_3asb_e2e` there), with a `cluster_name` the
seed script checks.

```sh
# Work Pulse with PR #299 (migrations M-P1 and M-P2; the FD-47 flow). A throw-away PostgreSQL 16 on its own port (here 5499) with
# cluster_name set, e.g. initdb + postgres -p 5499 -c cluster_name=<name>; never 5432.
cd ~/RubymineProjects/WorkPulse
export RAILS_ENV=test WORK_PULSE_E2E=1 E2E_DB_NAME=work_pulse_3asb_e2e DB_HOST=127.0.0.1 DB_PORT=5499 \
       E2E_PHONE_CLUSTER=<name> PHONE_SIGN_IN_ORIGIN=http://localhost:5174
createdb -h 127.0.0.1 -p 5499 work_pulse_3asb_e2e       # on the disposable server only
bin/rails db:schema:load                                # schema load on that empty database (includes M-P1)
E2E_PHONE_NUMBERS=$(bin/rails runner ~/RubymineProjects/3asb-web/apps/web/e2e/work-pulse/seed_phone_sign_in.rb)
bin/rails server -b 127.0.0.1 -p 3002 -P tmp/pids/e2e-phone-3002.pid

# Second terminal
cd ~/RubymineProjects/3asb-web/apps/web
E2E_WORK_PULSE_ORIGIN=http://127.0.0.1:3002 E2E_PHONE_NUMBERS='<the JSON the seed printed>' \
E2E_PHONE_OUTBOX=~/RubymineProjects/WorkPulse/tmp/e2e/otp-outbox.jsonl npx playwright test --project phone
```

- `PHONE_SIGN_IN_ORIGIN` must be exactly the browser's origin (the Vite server); Rails refuses any other `Origin`.
  When port 5174 is taken, set `E2E_VITE_PORT` and use the same port in `PHONE_SIGN_IN_ORIGIN`.
- Since FD-47 the unknown number also receives a (fake-adapter) code; entering it shows the no-account outcome
  (Join / Create) with no phone session.
- The seed marks the synthetic number verified directly: a number set through the API is stored unverified (OTP-D12).
- **Codes** are read by the test runner from the fake adapter's outbox file (mode 600, written only in the test
  environment with the E2E profile). No application endpoint returns a code, and none must ever be added.
- The seed switches phone sign-in **on in that database only**. Production is unaffected; nothing here sends a
  message.
- Rate limits: 5 starts per number per 15 minutes per IP. Restart Rails (memory cache) to run again sooner.

### Business join (`business-join.spec.ts`, Playwright project `join`)

Search → business → employee information (with an optional email) → ID photos → submitted, then the business
reviews the request in Work Pulse's Employee Add Requests page (`/employee_data_requests`, the one list for
manager, self-service join and invite-link requests): approved, it becomes an employee with the applicant's data and
both ID photos; rejected, no account ever exists. There is no code step while Work Pulse's contact verification for
join requests is off (2026-12-26, until OTP delivery is operational): the spec checks the request and the approved
account keep the phone and email unverified. Nothing is intercepted. It needs Work Pulse in its **test**
environment with the E2E profile (the seed turns the business's "Accept Employee Join Requests" setting on;
no OTP flow is switched), on its **own disposable PostgreSQL server** with a `cluster_name` the seed checks.

```sh
# A throw-away PostgreSQL on its own port (here 5499, never 5432), e.g.
#   initdb -D <dir> -U postgres --auth=trust && pg_ctl -D <dir> -o "-p 5499 -c cluster_name=<name>" start
cd ~/RubymineProjects/WorkPulse            # a checkout with business discovery (2026-12-25)
export RAILS_ENV=test WORK_PULSE_E2E=1 E2E_DB_NAME=work_pulse_3asb_e2e DB_HOST=127.0.0.1 DB_PORT=5499
createdb -h 127.0.0.1 -p 5499 -U postgres work_pulse_3asb_e2e   # on the disposable server only
bin/rails db:schema:load
E2E_JOIN_SEED=$(E2E_JOIN_CLUSTER=<name> bin/rails runner ~/RubymineProjects/3asb-web/apps/web/e2e/work-pulse/seed_business_join.rb)
bin/rails server -b 127.0.0.1 -p 3002 -P tmp/pids/e2e-join-3002.pid

# Second terminal
cd ~/RubymineProjects/3asb-web/apps/web
E2E_WORK_PULSE_ORIGIN=http://127.0.0.1:3002 E2E_JOIN_DB_PORT=5499 E2E_JOIN_SEED='<the JSON the seed printed>' \
npx playwright test --project join
```

- The seed creates two synthetic businesses (one accepting requests, through the audited join-request setting
  service; one not) and prints the reviewer's synthetic sign-in with a random password. Keep that output out of the repository.
- The spec reads the disposable database with `psql` (port from `E2E_JOIN_DB_PORT`; 5432 is refused) to check
  that no account exists before approval or after rejection.
- Each run uses new synthetic applicants (Work Pulse keeps one open request per phone, national ID and email), so
  it can be rerun on the same database. Rate limits: 5 submissions per phone per 15 minutes per IP; restart Rails
  to clear them.
