class MessagesController < ApplicationController
  def create
    ticket = Ticket.find(params[:ticket_id])
    render json: ticket.reply!(params[:body]), status: :created
  end
end
