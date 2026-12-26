class FaqsController < ApplicationController
  allow_unauthenticated_access

  def index
    render json: Faq.order(:slug).as_json(only: %i[slug title])
  end

  def show
    render json: Faq.find_by!(slug: params[:slug]).as_json(only: %i[slug title body])
  end
end
