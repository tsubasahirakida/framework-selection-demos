class TicketMailDeliveryJob < ActionMailer::MailDeliveryJob
  queue_as :default

  def perform(*args)
    # Do something later
  end
end
