# Synthetic phone sign-in data for e2e/phone-sign-in.spec.ts. A DISPOSABLE database only.
#
# Run from a Work Pulse checkout at or after c403091f, in Rails' test environment with the E2E profile
# (the only place the fake message adapter is live and writes codes to tmp/e2e/otp-outbox.jsonl):
#
#   RAILS_ENV=test WORK_PULSE_E2E=1 E2E_DB_NAME=work_pulse_3asb_e2e \
#   E2E_PHONE_CLUSTER=<cluster_name of the disposable server> bin/rails runner <this file>
#
# It refuses unless: the test environment with the E2E profile; the database work_pulse_3asb_e2e; a
# cluster_name equal to E2E_PHONE_CLUSTER (so the shared local server, which has none, is never used);
# no users yet. It switches phone sign-in on in THAT database only.
require "json"

expected = ENV.fetch("E2E_PHONE_CLUSTER", "")
cluster, db = ActiveRecord::Base.connection.select_rows("SELECT current_setting('cluster_name'), current_database()").first
abort("refusing: RAILS_ENV=test with WORK_PULSE_E2E=1 only") unless Rails.env.test? && Deployment::E2eProfile.active?
abort("refusing: connected to #{db.inspect}") unless db == "work_pulse_3asb_e2e"
abort("refusing: set E2E_PHONE_CLUSTER to the disposable server's cluster_name") if expected.empty?
abort("refusing: cluster #{cluster.inspect} is not #{expected.inspect}") unless cluster == expected
abort("refusing: the database already has users") if User.exists?

PHONE = "+201012340099"   # has an account
UNKNOWN = "+201012340098" # has none

ActiveRecord::Base.transaction do
  business = Business.create!(name: "3asb E2E Phone Co.", timezone: "Africa/Cairo", working_days_per_month: 26,
                              active: true, phone_country: "EG")
  owner = User.create!(business: business, email: "e2e-phone-owner@example.test", first_name: "Owner", last_name: "E2E",
                       active: true, password: SecureRandom.base58(24))
  business.update!(owner_id: owner.id)
  phone_user = User.create!(business: business, email: "e2e-phone@example.test", first_name: "Phone", last_name: "E2E",
                            active: true, password: SecureRandom.base58(24), phone_number: PHONE)
  # A number set by an administrator is stored unverified (OTP-D12); this synthetic one stands for a number its
  # holder has verified, so it is marked so directly (the user generation trigger records the change).
  phone_user.update_columns(phone_number_status: "verified")
end

# A database loaded from db/schema.rb has no switch row (migration M-P1 inserts it, disabled): insert it the same
# way, then switch on through the audited operator service.
ActiveRecord::Base.transaction do
  connection = ActiveRecord::Base.connection
  connection.execute("SET LOCAL workpulse.operator = '3asb e2e'")
  connection.execute("SET LOCAL workpulse.change_reason = 'disposable E2E database'")
  connection.execute("INSERT INTO phone_sign_in_switch (id, enabled) VALUES (1, false) ON CONFLICT (id) DO NOTHING")
end
OrganizationAccess::Identity::PhoneSignInGlobalSwitch.new(operator: "3asb e2e", reason: "disposable E2E database").enable!
Deployment::E2eOutbox.reset!
flags = OrganizationAccess::Identity::Flags
abort("phone sign-in is not offered: #{flags.phone_sign_in_ready?.inspect}") unless flags.phone_sign_in_offered?

puts JSON.generate(phone: PHONE, unknown: UNKNOWN)
