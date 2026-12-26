use axum::Json;
use axum::extract::{Path, State};
use serde::Serialize;
use sqlx::SqlitePool;

use crate::error::ApiError;

#[derive(Serialize)]
pub struct FaqSummary {
    slug: String,
    title: String,
}

#[derive(Serialize)]
pub struct Faq {
    slug: String,
    title: String,
    body: String,
}

pub async fn list(State(db): State<SqlitePool>) -> Result<Json<Vec<FaqSummary>>, ApiError> {
    let faqs = sqlx::query_as!(FaqSummary, "SELECT slug, title FROM faqs ORDER BY slug")
        .fetch_all(&db)
        .await?;
    Ok(Json(faqs))
}

pub async fn show(
    State(db): State<SqlitePool>,
    Path(slug): Path<String>,
) -> Result<Json<Faq>, ApiError> {
    let faq = sqlx::query_as!(
        Faq,
        "SELECT slug, title, body FROM faqs WHERE slug = ?",
        slug
    )
    .fetch_optional(&db)
    .await?
    .ok_or(ApiError::NotFound)?;
    Ok(Json(faq))
}
