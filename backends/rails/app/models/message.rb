class Message < ApplicationRecord
  belongs_to :ticket

  normalizes :body, with: ->(value) { value.strip }

  validates :body, presence: true, length: { maximum: 10_000 }, string_input: true

  def as_json(options = nil)
    super({ only: %i[id ticket_id author body created_at] }.merge(options.to_h))
  end
end
