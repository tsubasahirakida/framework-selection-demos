Rails.application.routes.draw do
  resource :session
  resources :passwords, param: :token
  # Define your application routes per the DSL in https://guides.rubyonrails.org/routing.html

  # Reveal health status on /up that returns 200 if the app boots with no exceptions, otherwise 500.
  # Can be used by load balancers and uptime monitors to verify that the app is live.
  get "up" => "rails/health#show", as: :rails_health_check

  resources :faqs, only: %i[index show], param: :slug
  resources :tickets, only: %i[index show create update] do
    resources :messages, only: :create
  end

  # 約束に合わせる：どのルートにも当たらないときも JSON で返す
  match "*path", via: :all, to: ->(_env) { [ 404, { "content-type" => "application/json" }, [ '{"error":"not_found"}' ] ] }
end
