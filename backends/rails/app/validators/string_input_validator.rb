# Active Record は 1 を "1" に変換して受け付けるので、文字列で送られたかを別に確かめる
class StringInputValidator < ActiveModel::EachValidator
  def validate_each(record, attribute, _value)
    record.errors.add(attribute, :invalid) unless record.read_attribute_before_type_cast(attribute).is_a?(String)
  end
end
