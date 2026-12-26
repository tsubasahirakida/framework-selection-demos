class AddAssigneeToTickets < ActiveRecord::Migration[8.1]
  def change
    add_reference :tickets, :assignee, null: false, foreign_key: true
  end
end
