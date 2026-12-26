mod db;
mod error;
mod faqs;
mod input;
mod tickets;

use axum::Router;
use axum::routing::{get, post};
use std::env;
use tokio::net::TcpListener;

use crate::error::ApiError;

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let port: u16 = env::var("PORT").unwrap_or("3000".into()).parse()?;
    let path = env::var("DATABASE_PATH").unwrap_or("app.sqlite3".into());
    let db = db::open(&path).await?;

    let app = Router::new()
        .route("/faqs", get(faqs::list))
        .route("/faqs/{slug}", get(faqs::show))
        .route("/tickets", get(tickets::list).post(tickets::create))
        .route("/tickets/{id}", get(tickets::show).patch(tickets::update))
        .route("/tickets/{id}/messages", post(tickets::reply))
        .fallback(async || ApiError::NotFound)
        .with_state(db);

    let listener = TcpListener::bind(("127.0.0.1", port)).await?;
    println!("http://127.0.0.1:{port}");
    axum::serve(listener, app).await?;
    Ok(())
}
