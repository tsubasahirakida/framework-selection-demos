class CreateFaqs < ActiveRecord::Migration[8.1]
  def change
    create_table :faqs do |t|
      t.string :slug, null: false
      t.string :title, null: false
      t.text :body, null: false

      t.timestamps
    end
    add_index :faqs, :slug, unique: true
  end
end
