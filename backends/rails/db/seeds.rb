# This file should ensure the existence of records required to run the application in every environment (production,
# development, test). The code here should be idempotent so that it can be executed at any point in every environment.
# The data can then be loaded with the bin/rails db:seed command (or created alongside the database with db:setup).

[
  [ "password-reset", "パスワードを忘れたとき", "ログイン画面の「パスワードを忘れた」から、登録したメールアドレスを送ってください。" ],
  [ "delete-account", "アカウントを削除するとき", "設定の画面から削除を申し込めます。削除すると元に戻せません。" ]
].each do |slug, title, body|
  Faq.create_with(title: title, body: body).find_or_create_by!(slug: slug)
end

%w[alice bob].each do |name|
  User.create_with(password: "#{name}-password").find_or_create_by!(email_address: "#{name}@example.com")
end
