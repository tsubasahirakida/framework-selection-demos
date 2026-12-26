class User < ApplicationRecord
  has_secure_password
  has_many :sessions, dependent: :destroy

  normalizes :email_address, with: ->(e) { e.strip.downcase }

  def as_json(options = nil)
    { "id" => id, "email" => email_address }
  end
end
