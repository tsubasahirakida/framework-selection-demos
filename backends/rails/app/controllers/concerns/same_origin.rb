# 別オリジンから来た状態変更を断る（CSRF 対策）。API モードのコントローラには保護が入らない
module SameOrigin
  extend ActiveSupport::Concern

  included do
    before_action :require_same_origin
  end

  private
    def require_same_origin
      return if request.get? || request.head? || request.options?

      site = request.headers["Sec-Fetch-Site"]
      allowed = site ? %w[same-origin none].include?(site) : request.origin.nil? || URI.parse(request.origin).authority == request.host_with_port
      render json: { error: "forbidden" }, status: :forbidden unless allowed
    rescue URI::InvalidURIError
      render json: { error: "forbidden" }, status: :forbidden
    end
end
