class ApplicationController < ActionController::API
  # API モードで外れている Cookie を戻す
  include ActionController::Cookies
  # 別オリジンの確認は、ログインの確認より先に行う
  include SameOrigin
  include Authentication
  # ここから下は、API の約束（camelCase のキーとエラーの形）に合わせるためのコード
  before_action :underscore_keys

  rescue_from ActiveRecord::RecordNotFound do
    render json: { error: "not_found" }, status: :not_found
  end
  rescue_from ActiveRecord::RecordInvalid do |error|
    render_invalid error.record.errors.attribute_names
  end
  rescue_from ActionDispatch::Http::Parameters::ParseError do
    render_invalid []
  end

  private

  def underscore_keys
    params.deep_transform_keys!(&:underscore)
  end

  def render_invalid(fields)
    render json: { error: "invalid", fields: fields.map { it.to_s.camelize(:lower) } }, status: :bad_request
  end
end
