# Synthetic directory and join-request data for e2e/business-join.spec.ts. A DISPOSABLE database only.
#
# Run from a Work Pulse checkout with business discovery (2026-12-25), in Rails' test environment with the
# E2E profile (the only place the fake message adapter is live and writes codes to tmp/e2e/otp-outbox.jsonl):
#
#   RAILS_ENV=test WORK_PULSE_E2E=1 E2E_DB_NAME=work_pulse_3asb_e2e DB_HOST=127.0.0.1 DB_PORT=<port> \
#   E2E_JOIN_CLUSTER=<cluster_name of the disposable server> bin/rails runner <this file>
#
# It refuses unless: the test environment with the E2E profile; the database work_pulse_3asb_e2e; a
# cluster_name equal to E2E_JOIN_CLUSTER (so the shared local server, which has none, is never used); no
# users yet. It turns "Accept Employee Join Requests" on for ONE synthetic business in THAT database only.
# Prints one JSON line: the reviewer's synthetic sign-in (random password) and the business names.
require "json"
require "securerandom"

expected = ENV.fetch("E2E_JOIN_CLUSTER", "")
cluster, db = ActiveRecord::Base.connection.select_rows("SELECT current_setting('cluster_name'), current_database()").first
abort("refusing: RAILS_ENV=test with WORK_PULSE_E2E=1 only") unless Rails.env.test? && Deployment::E2eProfile.active?
abort("refusing: connected to #{db.inspect}") unless db == "work_pulse_3asb_e2e"
abort("refusing: set E2E_JOIN_CLUSTER to the disposable server's cluster_name") if expected.empty?
abort("refusing: cluster #{cluster.inspect} is not #{expected.inspect}") unless cluster == expected
abort("refusing: the database already has users") if User.exists?

ACCEPTING = "3asb E2E Join Bakery".freeze
CLOSED = "3asb E2E Join Closed Co.".freeze
password = SecureRandom.base58(24)

def synthetic_business(name, owner_email, password)
  business = Business.create!(name: name, timezone: "Africa/Cairo", working_days_per_month: 26, active: true,
                              phone_country: "EG")
  owner = User.create!(business: business, email: owner_email, first_name: "Owner", last_name: "E2E", active: true,
                       password: password)
  business.update!(owner_id: owner.id)
  [ business, owner ]
end

business, owner = ActiveRecord::Base.transaction do
  open_business, open_owner = synthetic_business(ACCEPTING, "e2e-join-owner@example.test", password)
  %w[Downtown Airport].each { |name| Branch.create!(business: open_business, name: "#{name} E2E", active: true) }
  synthetic_business(CLOSED, "e2e-join-closed@example.test", SecureRandom.base58(24))
  [ open_business, open_owner ]
end

# The business's own "Accept Employee Join Requests" setting (Work Pulse 2026-12-28), through its audited
# service, as the owner would from Settings. No OTP flow switch is needed or changed.
result = OrganizationAccess::JoinRequestIntakeSetting.call(business_id: business.id, actor: owner, accepting: true)
abort("could not turn join requests on: #{result.error}") unless result.ok?
abort("the business is not accepting requests") unless OrganizationAccess::JoinRequestIntake.accepting?(business.reload)

Deployment::E2eOutbox.reset!
puts JSON.generate(reviewer: { login: owner.email, password: password }, accepting: ACCEPTING, closed: CLOSED)
