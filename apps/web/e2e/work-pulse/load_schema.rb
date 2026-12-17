# Loads Work Pulse's existing db/schema.rb into the separate 3asb E2E database only.
db = ActiveRecord::Base.connection_db_config.database
abort("refusing: connected to #{db.inspect}, expected work_pulse_3asb_e2e") unless db == "work_pulse_3asb_e2e" && Rails.env.development?
abort("refusing: database is not empty") if ActiveRecord::Base.connection.tables.any?
ActiveRecord::Migration.verbose = false
load Rails.root.join("db/schema.rb").to_s
puts "loaded schema into #{db}: #{ActiveRecord::Base.connection.tables.size} tables"
