# Synthetic accounts for the 3asb Playwright suite. Separate E2E database only.
# Run from the Work Pulse checkout (see ../README.md):
#   DB_NAME=work_pulse_3asb_e2e SOLID_QUEUE_IN_PUMA=false bin/rails runner <this file> <credentials.json>
# Passwords are random per run and written only to the credentials file (mode 600), outside both repositories.
require "securerandom"
require "json"
db = ActiveRecord::Base.connection_db_config.database
abort("refusing: connected to #{db.inspect}") unless db == "work_pulse_3asb_e2e" && Rails.env.development?
abort("refusing: the E2E database already has users") if User.exists?

out = ARGV.fetch(0)
keys = %w[owner staff branches auth-ar auth-en]
passwords = keys.to_h { |key| [key, SecureRandom.base58(20)] }

ActiveRecord::Base.transaction do
  business = Business.create!(name: "3asb E2E Synthetic Co.", timezone: "Africa/Cairo", working_days_per_month: 26, active: true)
  Branch.create!(name: "E2E Main Branch", business: business, active: true, geolocation_enabled: false)
  Branch.create!(name: "E2E Second Branch", business: business, active: true, geolocation_enabled: false)
  role = PermissionRole.create!(business: business, name: "E2E Branch admin", permissions: ["manage_branches"])

  mk = lambda do |key, first, extra = {}|
    User.create!({ business: business, email: "e2e-#{key}@example.test", first_name: first, last_name: "E2E",
                   active: true, password: passwords[key], password_confirmation: passwords[key] }.merge(extra))
  end
  owner = mk.call("owner", "Owner")
  business.update!(owner_id: owner.id)
  mk.call("staff", "Staff")
  mk.call("branches", "Branches", permission_role: role)
  # One account per language for the sign-in suite, which signs in repeatedly
  # (Work Pulse allows 10 logins per 5 minutes per login).
  mk.call("auth-ar", "Auth")
  mk.call("auth-en", "Auth")
end

File.write(out, JSON.pretty_generate(passwords.to_h { |k, v| [k, { "login" => "e2e-#{k}@example.test", "password" => v }] }))
File.chmod(0o600, out)
puts "users: #{User.count}, businesses: #{Business.count}"
