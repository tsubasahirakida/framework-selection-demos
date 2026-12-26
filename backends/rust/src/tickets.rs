use axum::Json;
use axum::extract::rejection::QueryRejection;
use axum::extract::{Path, Query, State};
use axum::http::StatusCode;
use serde::{Deserialize, Serialize};
use sqlx::SqlitePool;

use crate::auth::Staff;
use crate::error::ApiError;
use crate::input::{Field, Input, invalid_fields, is_email, optional, text};
use crate::mail::{self, Mailer};

// DB の文字列と Rust の列挙型の対応。ここにない値は作れない
#[derive(Clone, Copy, Serialize, Deserialize, sqlx::Type)]
#[serde(rename_all = "lowercase")]
#[sqlx(rename_all = "lowercase")]
pub enum Status {
    Open,
    Answered,
    Closed,
}

#[derive(Clone, Copy, Serialize, Deserialize, sqlx::Type)]
#[serde(rename_all = "lowercase")]
#[sqlx(rename_all = "lowercase")]
pub enum Priority {
    Low,
    Normal,
    High,
}

#[derive(Clone, Copy, Serialize, sqlx::Type)]
#[serde(rename_all = "lowercase")]
#[sqlx(rename_all = "lowercase")]
pub enum Author {
    Customer,
    Staff,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Ticket {
    id: i64,
    subject: String,
    customer_email: String,
    status: Status,
    priority: Priority,
    assignee_id: Option<i64>,
    created_at: String,
}

impl Ticket {
    /// 見えるのは、自分の担当と未担当だけ
    fn visible_to(&self, staff: &Staff) -> bool {
        self.assignee_id.is_none_or(|id| id == staff.id)
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Message {
    id: i64,
    ticket_id: i64,
    author: Author,
    body: String,
    created_at: String,
}

#[derive(Serialize)]
pub struct TicketDetail {
    #[serde(flatten)]
    ticket: Ticket,
    messages: Vec<Message>,
}

#[derive(Deserialize)]
pub struct ListQuery {
    #[serde(default)]
    status: Field<Status>,
    #[serde(default)]
    priority: Field<Priority>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NewTicket {
    #[serde(default)]
    subject: Field<String>,
    #[serde(default)]
    customer_email: Field<String>,
    #[serde(default)]
    body: Field<String>,
}

#[derive(Deserialize)]
pub struct Reply {
    #[serde(default)]
    body: Field<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Patch {
    #[serde(default)]
    status: Field<Status>,
    #[serde(default)]
    priority: Field<Priority>,
    // null は「担当を外す」。送られていないのとは区別する
    #[serde(default)]
    assignee_id: Field<Option<i64>>,
}

/// パスの id の問い合わせを返す。ない、または見えないときは 404
async fn require_ticket(db: &SqlitePool, staff: &Staff, id: &str) -> Result<Ticket, ApiError> {
    let id: i64 = id.parse().map_err(|_| ApiError::NotFound)?;
    find_ticket(db, id)
        .await?
        .filter(|ticket| ticket.visible_to(staff))
        .ok_or(ApiError::NotFound)
}

async fn find_ticket(db: &SqlitePool, id: i64) -> Result<Option<Ticket>, sqlx::Error> {
    sqlx::query_as!(
        Ticket,
        r#"SELECT id, subject, customer_email, status AS "status: Status",
                  priority AS "priority: Priority", assignee_id, created_at
           FROM tickets WHERE id = ?"#,
        id
    )
    .fetch_optional(db)
    .await
}

pub async fn list(
    State(db): State<SqlitePool>,
    staff: Staff,
    query: Result<Query<ListQuery>, QueryRejection>,
) -> Result<Json<Vec<Ticket>>, ApiError> {
    let Query(query) = query?;
    let mut errors = Vec::new();
    let status = optional(query.status, "status", &mut errors);
    let priority = optional(query.priority, "priority", &mut errors);
    if !errors.is_empty() {
        return Err(ApiError::Invalid(errors));
    }
    let tickets = sqlx::query_as!(
        Ticket,
        r#"SELECT id, subject, customer_email, status AS "status: Status",
                  priority AS "priority: Priority", assignee_id, created_at
           FROM tickets
           WHERE (assignee_id IS NULL OR assignee_id = ?1)
             AND (?2 IS NULL OR status = ?2) AND (?3 IS NULL OR priority = ?3)
           ORDER BY created_at DESC, id DESC"#,
        staff.id,
        status,
        priority
    )
    .fetch_all(&db)
    .await?;
    Ok(Json(tickets))
}

pub async fn show(
    State(db): State<SqlitePool>,
    staff: Staff,
    Path(id): Path<String>,
) -> Result<Json<TicketDetail>, ApiError> {
    let ticket = require_ticket(&db, &staff, &id).await?;
    let messages = sqlx::query_as!(
        Message,
        r#"SELECT id, ticket_id, author AS "author: Author", body, created_at
           FROM messages WHERE ticket_id = ? ORDER BY created_at, id"#,
        ticket.id
    )
    .fetch_all(&db)
    .await?;
    Ok(Json(TicketDetail { ticket, messages }))
}

pub async fn create(
    State(db): State<SqlitePool>,
    Input(input): Input<NewTicket>,
) -> Result<(StatusCode, Json<Ticket>), ApiError> {
    let subject = text(input.subject, 200);
    let customer_email = text(input.customer_email, 254).filter(|email| is_email(email));
    let body = text(input.body, 10_000);
    let checks = [
        ("subject", subject.is_some()),
        ("customerEmail", customer_email.is_some()),
        ("body", body.is_some()),
    ];
    let (Some(subject), Some(customer_email), Some(body)) = (subject, customer_email, body) else {
        return Err(invalid_fields(&checks));
    };

    let mut tx = db.begin().await?;
    let id = sqlx::query!(
        "INSERT INTO tickets (subject, customer_email, created_at)
         VALUES (?, ?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))",
        subject,
        customer_email
    )
    .execute(&mut *tx)
    .await?
    .last_insert_rowid();
    sqlx::query!(
        "INSERT INTO messages (ticket_id, author, body, created_at)
         VALUES (?, 'customer', ?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))",
        id,
        body
    )
    .execute(&mut *tx)
    .await?;
    tx.commit().await?;

    let ticket = find_ticket(&db, id).await?.ok_or(ApiError::NotFound)?;
    Ok((StatusCode::CREATED, Json(ticket)))
}

pub async fn reply(
    State(db): State<SqlitePool>,
    State(mailer): State<Mailer>,
    staff: Staff,
    Path(id): Path<String>,
    Input(input): Input<Reply>,
) -> Result<(StatusCode, Json<Message>), ApiError> {
    let ticket = require_ticket(&db, &staff, &id).await?;
    let body = text(input.body, 10_000).ok_or(ApiError::Invalid(vec!["body"]))?;

    let mut tx = db.begin().await?;
    sqlx::query!(
        "UPDATE tickets SET status = 'answered' WHERE id = ?",
        ticket.id
    )
    .execute(&mut *tx)
    .await?;
    let message_id = sqlx::query!(
        "INSERT INTO messages (ticket_id, author, body, created_at)
         VALUES (?, 'staff', ?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))",
        ticket.id,
        body
    )
    .execute(&mut *tx)
    .await?
    .last_insert_rowid();
    let message = sqlx::query_as!(
        Message,
        r#"SELECT id, ticket_id, author AS "author: Author", body, created_at
           FROM messages WHERE id = ?"#,
        message_id
    )
    .fetch_one(&mut *tx)
    .await?;
    let subject = format!("Re: {}", ticket.subject);
    mail::enqueue(&mut tx, &ticket.customer_email, &subject, &body).await?;
    tx.commit().await?;
    // 送るのは別のタスクなので、SMTP の返事を待たずに応答する
    mailer.wake();
    Ok((StatusCode::CREATED, Json(message)))
}

pub async fn update(
    State(db): State<SqlitePool>,
    staff: Staff,
    Path(id): Path<String>,
    Input(patch): Input<Patch>,
) -> Result<Json<Ticket>, ApiError> {
    let ticket = require_ticket(&db, &staff, &id).await?;
    let mut errors = Vec::new();
    let status = optional(patch.status, "status", &mut errors);
    let priority = optional(patch.priority, "priority", &mut errors);
    let assignee_id = optional(patch.assignee_id, "assigneeId", &mut errors);
    if errors.is_empty() && status.is_none() && priority.is_none() && assignee_id.is_none() {
        errors = vec!["status", "priority", "assigneeId"];
    }
    if let Some(Some(user_id)) = assignee_id {
        let user = sqlx::query!("SELECT id FROM users WHERE id = ?", user_id)
            .fetch_optional(&db)
            .await?;
        if user.is_none() {
            errors.push("assigneeId");
        }
    }
    if !errors.is_empty() {
        return Err(ApiError::Invalid(errors));
    }
    sqlx::query!(
        "UPDATE tickets SET status = coalesce(?, status), priority = coalesce(?, priority)
         WHERE id = ?",
        status,
        priority,
        ticket.id
    )
    .execute(&db)
    .await?;
    if let Some(assignee_id) = assignee_id {
        sqlx::query!(
            "UPDATE tickets SET assignee_id = ? WHERE id = ?",
            assignee_id,
            ticket.id
        )
        .execute(&db)
        .await?;
    }
    Ok(Json(
        find_ticket(&db, ticket.id)
            .await?
            .ok_or(ApiError::NotFound)?,
    ))
}
