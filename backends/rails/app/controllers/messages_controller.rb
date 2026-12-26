class MessagesController < ApplicationController
  def create
    ticket = Ticket.visible_to(Current.user).find(params[:ticket_id])
    render json: ticket.reply!(params[:body]), status: :created
  end
end
