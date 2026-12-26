class ApplicationRecord < ActiveRecord::Base
  primary_abstract_class

  # API の約束に合わせて、JSON のキーを camelCase にする
  def as_json(options = nil)
    super.transform_keys { it.camelize(:lower) }
  end
end
