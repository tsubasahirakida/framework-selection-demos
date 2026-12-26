use axum::Json;
use axum::extract::{FromRequest, Request};
use serde::de::DeserializeOwned;
use serde::{Deserialize, Deserializer};
use serde_json::Value;

use crate::error::ApiError;

/// JSON の本文を T にする抽出子。オブジェクトでない本文は 400
pub struct Input<T>(pub T);

impl<S: Send + Sync, T: DeserializeOwned> FromRequest<S> for Input<T> {
    type Rejection = ApiError;

    async fn from_request(request: Request, state: &S) -> Result<Self, ApiError> {
        let invalid = || ApiError::Invalid(vec![]);
        let Json(value) = Json::<Value>::from_request(request, state)
            .await
            .map_err(|_| invalid())?;
        if !value.is_object() {
            return Err(invalid());
        }
        serde_json::from_value(value)
            .map(Input)
            .map_err(|_| invalid())
    }
}

/// 送られた項目の状態。型が合わなくても読み込みは止めず、Invalid にする
/// （不正な項目の名前を、まとめて返すため）
#[derive(Default)]
pub enum Field<T> {
    #[default]
    Missing,
    Invalid,
    Value(T),
}

impl<'de, T: DeserializeOwned> Deserialize<'de> for Field<T> {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        let value = Value::deserialize(deserializer)?;
        Ok(serde_json::from_value(value).map_or(Field::Invalid, Field::Value))
    }
}

/// 省略できる項目。不正なら名前を errors に足す
pub fn optional<T>(
    field: Field<T>,
    name: &'static str,
    errors: &mut Vec<&'static str>,
) -> Option<T> {
    match field {
        Field::Missing => None,
        Field::Invalid => {
            errors.push(name);
            None
        }
        Field::Value(value) => Some(value),
    }
}

/// 使える文字列なら前後の空白を除いて返し、そうでなければ None
pub fn text(field: Field<String>, max: usize) -> Option<String> {
    let Field::Value(value) = field else {
        return None;
    };
    let trimmed = value.trim();
    (!trimmed.is_empty() && trimmed.chars().count() <= max).then(|| trimmed.to_owned())
}

/// 区切り文字を禁じて、宛先が1件だけになるようにする
pub fn is_email(value: &str) -> bool {
    let forbidden = |c: char| c.is_whitespace() || ",;<>".contains(c);
    match value.split_once('@') {
        Some((local, domain)) => {
            !local.is_empty()
                && !domain.contains('@')
                && domain.trim_matches('.').contains('.')
                && !value.contains(forbidden)
        }
        None => false,
    }
}

/// エラーになった項目の名前を集める
pub fn invalid_fields(checks: &[(&'static str, bool)]) -> ApiError {
    ApiError::Invalid(
        checks
            .iter()
            .filter(|(_, ok)| !ok)
            .map(|(name, _)| *name)
            .collect(),
    )
}
