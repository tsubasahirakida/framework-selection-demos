class Ticket < ApplicationRecord
  # 最初のメッセージになる本文。tickets の列ではない
  attribute :body, :string

  belongs_to :assignee, class_name: "User", optional: true
  has_many :messages, -> { order(:created_at, :id) }, inverse_of: :ticket

  enum :status, %w[open answered closed].index_by(&:itself), validate: true
  enum :priority, %w[low normal high].index_by(&:itself), validate: true

  normalizes :subject, :customer_email, :body, with: ->(value) { value.strip }

  validates :subject, presence: true, length: { maximum: 200 }, string_input: true
  validates :customer_email, length: { maximum: 254 }, format: { with: URI::MailTo::EMAIL_REGEXP }, string_input: true
  validates :body, presence: true, length: { maximum: 10_000 }, string_input: true, on: :create

  validate :assignee_must_exist

  # 見えるのは、自分の担当と未担当だけ
  scope :visible_to, ->(user) { where(assignee_id: [ nil, user.id ]) }

  after_create { messages.create!(author: "customer", body: body) }

  def reply!(body)
    message = transaction do
      answered!
      messages.create!(author: "staff", body: body)
    end
    # ジョブは別の SQLite ファイルに入るので、返信を保存し終えてから積む
    TicketMailer.reply(message).deliver_later
    message
  end

  private def assignee_must_exist
    raw = read_attribute_before_type_cast(:assignee_id)
    errors.add(:assignee_id, :invalid) unless raw.nil? || (raw.is_a?(Integer) && assignee)
  end

  def as_json(options = nil)
    super({ only: %i[id subject customer_email status priority assignee_id created_at] }.merge(options.to_h))
  end
end
