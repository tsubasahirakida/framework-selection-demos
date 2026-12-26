class TicketsController < ApplicationController
  allow_unauthenticated_access only: :create

  def index
    tickets = Ticket.visible_to(Current.user).order(created_at: :desc, id: :desc)
    if params.key?(:status)
      return render_invalid([ :status ]) unless Ticket.statuses.key?(params[:status])

      tickets = tickets.where(status: params[:status])
    end
    if params.key?(:priority)
      return render_invalid([ :priority ]) unless Ticket.priorities.key?(params[:priority])

      tickets = tickets.where(priority: params[:priority])
    end
    render json: tickets
  end

  def show
    ticket = Ticket.visible_to(Current.user).find(params[:id])
    render json: ticket.as_json.merge(messages: ticket.messages.as_json)
  end

  def create
    render json: Ticket.create!(params.permit(:subject, :customer_email, :body)), status: :created
  end

  def update
    ticket = Ticket.visible_to(Current.user).find(params[:id])
    attributes = params.permit(:status, :priority, :assignee_id)
    return render_invalid([ :status, :priority, :assignee_id ]) if attributes.empty?

    ticket.update!(attributes)
    render json: ticket
  end
end
