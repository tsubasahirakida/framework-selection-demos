class TicketMailer < ApplicationMailer
  self.delivery_job = TicketMailDeliveryJob

  def reply(message)
    @message = message

    mail to: message.ticket.customer_email, subject: "Re: #{message.ticket.subject}"
  end
end
