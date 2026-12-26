class ApplicationMailer < ActionMailer::Base
  default from: ENV.fetch("MAIL_FROM", "support@example.com")
  layout "mailer"
end
