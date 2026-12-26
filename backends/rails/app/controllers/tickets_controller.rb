class TicketsController < ApplicationController
  def index
    tickets = Ticket.order(created_at: :desc, id: :desc)
    if params.key?(:status)
      return render_invalid([ :status ]) unless Ticket.statuses.key?(params[:status])

      tickets = tickets.where(status: params[:status])
    end
    render json: tickets
  end

  def show
    ticket = Ticket.find(params[:id])
    render json: ticket.as_json.merge(messages: ticket.messages.as_json)
  end

  def create
    render json: Ticket.create!(params.permit(:subject, :customer_email, :body)), status: :created
  end

  def update
    ticket = Ticket.find(params[:id])
    attributes = params.permit(:status)
    return render_invalid([ :status ]) if attributes.empty?

    ticket.update!(attributes)
    render json: ticket
  end
end
