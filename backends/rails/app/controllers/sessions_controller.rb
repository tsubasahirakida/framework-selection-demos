class SessionsController < ApplicationController
  allow_unauthenticated_access only: :create
  # 試験では短い間に何度もログインするので、上限は環境変数で広げられるようにする
  rate_limit to: Integer(ENV.fetch("LOGIN_RATE_LIMIT", 10)), within: 3.minutes, only: :create,
    with: -> { render json: { error: "too_many_requests" }, status: :too_many_requests }

  def show
    render json: Current.user
  end

  def create
    missing = %i[email password].reject { params[it].is_a?(String) && params[it].present? }
    return render_invalid(missing) if missing.any?

    if user = User.authenticate_by(email_address: params[:email], password: params[:password])
      start_new_session_for user
      render json: user
    else
      request_authentication
    end
  end

  def destroy
    terminate_session
    head :no_content
  end
end
