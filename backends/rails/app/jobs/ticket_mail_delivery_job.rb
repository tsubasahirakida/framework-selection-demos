# メールを送るジョブ。失敗したら、時間を置いて再送する（最初の1回と再送3回）
class TicketMailDeliveryJob < ActionMailer::MailDeliveryJob
  retry_on StandardError, attempts: 4, wait: Integer(ENV.fetch("MAIL_RETRY_MS", 60_000)).fdiv(1000).seconds, jitter: 0
end
