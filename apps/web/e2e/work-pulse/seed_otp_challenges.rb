# Synthetic one-time-code challenges for otp-status.spec.ts. Separate E2E database only.
# Run from a Work Pulse checkout at or after PR #292 (see ../README.md):
#   DB_NAME=work_pulse_3asb_e2e SOLID_QUEUE_IN_PUMA=false bin/rails runner <this file> <registration count>
#
# Development cannot switch an OTP flow on (the fake adapter is live only in the test
# environment, by design), so a real start can never create a challenge here. This
# script writes the challenges a start would have written, so the browser can read
# their status, verify and resend against real Rails. Nothing is generated, sent or
# delivered: there is no destination (no phone number, no email) and the code digest
# matches no code. Prints one JSON line (tokens are E2E-only and expire in 30 minutes).
require "json"
require "securerandom"

db = ActiveRecord::Base.connection_db_config.database
abort("refusing: connected to #{db.inspect}") unless db == "work_pulse_3asb_e2e" && Rails.env.development?
abort("refusing: Work Pulse before PR #292") unless Verification.respond_to?(:status)

business = Business.find_by!(name: "3asb E2E Synthetic Co.")
owner = User.find_by!(email: "e2e-owner@example.test", business: business)
staff = User.find_by!(email: "e2e-staff@example.test", business: business)
count = Integer(ARGV.fetch(0, "1"))
now = Time.current

# A pending WhatsApp code, as the delivery job leaves it once Meta has accepted it.
challenge = lambda do |purpose, subject = nil|
  Verification::Challenge.create!(
    public_id: SecureRandom.uuid, purpose: purpose, channel: "whatsapp",
    destination_digest: SecureRandom.hex(32), supersede_key_digest: SecureRandom.hex(32),
    destination: nil, destination_hint: "+20 ••• ••• ••00", subject: subject, business_id: subject&.business_id,
    locale: "en", code_digest: SecureRandom.hex(32), code_issued_at: now, code_expires_at: now + 10.minutes,
    last_sent_at: now, status: "pending", delivery_channel: "whatsapp", delivery_state: "submitted", deliveries_count: 1
  )
end

# One active invite link per business: reuse it (its token decrypts with the E2E-only keys).
link = BusinessRegistrationLink.active.find_by(business: business) || begin
  token = "e2e-#{SecureRandom.base58(24)}"
  BusinessRegistrationLink.create!(business: business, created_by: owner, token: token,
                                   token_digest: BusinessRegistrationLink.digest(token))
end
link_token = link.token
registration_verifier = Rails.application.message_verifier("otp_registration_challenge")
registration = Array.new(count) do
  record = challenge.call("registration")
  token = registration_verifier.generate({ "public_id" => record.public_id, "link_id" => link.id,
                                           "first_name" => "Salma", "last_name" => "E2E" },
                                         purpose: "otp_challenge:registration", expires_in: Verification::Policy::CHALLENGE_LIFETIME)
  { public_id: record.public_id, token: token }
end

# Contact flows: challenges of the staff account (subject), for the ownership checks.
contact = %w[contact_verification contact_change].to_h do |purpose|
  record = challenge.call(purpose, staff)
  [ purpose, { public_id: record.public_id, token: OrganizationAccess::Identity::ChallengeToken.generate(record.public_id, purpose: purpose) } ]
end

puts JSON.generate({ registration_link: link_token, registration: registration, contact: contact })
