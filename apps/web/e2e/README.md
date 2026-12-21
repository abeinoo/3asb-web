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
