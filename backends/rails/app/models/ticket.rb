class Ticket < ApplicationRecord
  # 最初のメッセージになる本文。tickets の列ではない
  attribute :body, :string

  has_many :messages, -> { order(:created_at, :id) }, inverse_of: :ticket

  enum :status, %w[open answered closed].index_by(&:itself), validate: true
  enum :priority, %w[low normal high].index_by(&:itself), validate: true

  normalizes :subject, :customer_email, :body, with: ->(value) { value.strip }

  validates :subject, presence: true, length: { maximum: 200 }, string_input: true
  validates :customer_email, length: { maximum: 254 }, format: { with: URI::MailTo::EMAIL_REGEXP }, string_input: true
  validates :body, presence: true, length: { maximum: 10_000 }, string_input: true, on: :create

  after_create { messages.create!(author: "customer", body: body) }

  def reply!(body)
    transaction do
      message = messages.create!(author: "staff", body: body)
      answered!
      message
    end
  end

  def as_json(options = nil)
    super({ only: %i[id subject customer_email status priority created_at] }.merge(options.to_h))
  end
end
