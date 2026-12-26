mod auth;
mod db;
mod error;
mod faqs;
mod input;
mod tickets;

use axum::Router;
use axum::response::IntoResponse;
use axum::routing::{get, post};
use std::env;
use tokio::net::TcpListener;
use tower_http::csrf::CsrfLayer;

use crate::error::ApiError;

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let port: u16 = env::var("PORT").unwrap_or("3000".into()).parse()?;
    let path = env::var("DATABASE_PATH").unwrap_or("app.sqlite3".into());
    let db = db::open(&path).await?;
    auth::seed_staff(&db).await?;

    // 別オリジンからの状態変更は、どのルートよりも先に断る（CSRF 対策）
    let csrf = CsrfLayer::new().with_rejection_response(|_| ApiError::Forbidden.into_response());

    let app = Router::new()
        .route("/faqs", get(faqs::list))
        .route("/faqs/{slug}", get(faqs::show))
        .route("/login", post(auth::login))
        .route("/logout", post(auth::logout))
        .route("/me", get(auth::me))
        .route("/tickets", get(tickets::list).post(tickets::create))
        .route("/tickets/{id}", get(tickets::show).patch(tickets::update))
        .route("/tickets/{id}/messages", post(tickets::reply))
        .fallback(async || ApiError::NotFound)
        .layer(csrf)
        .with_state(db);

    let listener = TcpListener::bind(("127.0.0.1", port)).await?;
    println!("http://127.0.0.1:{port}");
    axum::serve(listener, app).await?;
    Ok(())
}
