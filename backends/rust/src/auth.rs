use std::sync::LazyLock;

use argon2::password_hash::phc::PasswordHash;
use argon2::{Argon2, PasswordHasher, PasswordVerifier};
use axum::Json;
use axum::extract::{FromRef, FromRequestParts, State};
use axum::http::StatusCode;
use axum::http::request::Parts;
use axum_extra::extract::cookie::{Cookie, CookieJar, SameSite};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use sqlx::SqlitePool;

use crate::error::ApiError;
use crate::input::{Field, Input, invalid_fields, text};

const SESSION: &str = "session";
const SESSION_SECONDS: i64 = 8 * 60 * 60;
const SESSION_AGE: std::time::Duration = std::time::Duration::from_secs(SESSION_SECONDS as u64);

/// ログインしている担当者。ハンドラの引数に書くと、未ログインは 401 になる
#[derive(Serialize)]
pub struct Staff {
    pub id: i64,
    email: String,
}

impl<S: Send + Sync> FromRequestParts<S> for Staff
where
    SqlitePool: FromRef<S>,
{
    type Rejection = ApiError;

    async fn from_request_parts(parts: &mut Parts, state: &S) -> Result<Self, ApiError> {
        let jar = CookieJar::from_headers(&parts.headers);
        let token = jar.get(SESSION).ok_or(ApiError::Unauthorized)?;
        let token_hash = digest(token.value());
        sqlx::query_as!(
            Staff,
            "SELECT users.id, users.email
             FROM sessions JOIN users ON users.id = sessions.user_id
             WHERE sessions.token_hash = ? AND sessions.expires_at > unixepoch()",
            token_hash
        )
        .fetch_optional(&SqlitePool::from_ref(state))
        .await?
        .ok_or(ApiError::Unauthorized)
    }
}

// DB にはトークンそのものではなく、ハッシュを持つ
fn digest(token: &str) -> String {
    hex(&Sha256::digest(token))
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|byte| format!("{byte:02x}")).collect()
}

// 塩は argon2 が乱数で作る。既定は Argon2id
fn hash_password(password: &str) -> String {
    Argon2::default()
        .hash_password(password.as_bytes())
        .expect("パスワードをハッシュにできない")
        .to_string()
}

fn verify_password(password: &str, stored: &str) -> bool {
    PasswordHash::new(stored).is_ok_and(|hash| {
        Argon2::default()
            .verify_password(password.as_bytes(), &hash)
            .is_ok()
    })
}

// いないメールでも照合を1回動かして、応答の時間に差が出にくくする
static DUMMY_HASH: LazyLock<String> = LazyLock::new(|| hash_password("dummy"));

pub async fn seed_staff(db: &SqlitePool) -> Result<(), sqlx::Error> {
    LazyLock::force(&DUMMY_HASH);
    for (email, password) in [
        ("alice@example.com", "alice-password"),
        ("bob@example.com", "bob-password"),
    ] {
        let password_hash = hash_password(password);
        sqlx::query!(
            "INSERT OR IGNORE INTO users (email, password_hash) VALUES (?, ?)",
            email,
            password_hash
        )
        .execute(db)
        .await?;
    }
    Ok(())
}

fn session_cookie(value: String) -> Cookie<'static> {
    Cookie::build((SESSION, value))
        .http_only(true)
        .same_site(SameSite::Lax)
        .path("/")
        .max_age(SESSION_AGE.try_into().expect("期限が長すぎる"))
        .secure(std::env::var("COOKIE_SECURE").is_ok_and(|value| value == "1"))
        .build()
}

async fn end_session(db: &SqlitePool, jar: &CookieJar) -> Result<(), sqlx::Error> {
    if let Some(token) = jar.get(SESSION) {
        let token_hash = digest(token.value());
        sqlx::query!("DELETE FROM sessions WHERE token_hash = ?", token_hash)
            .execute(db)
            .await?;
    }
    Ok(())
}

#[derive(Deserialize)]
pub struct Login {
    #[serde(default)]
    email: Field<String>,
    #[serde(default)]
    password: Field<String>,
}

pub async fn login(
    State(db): State<SqlitePool>,
    jar: CookieJar,
    Input(input): Input<Login>,
) -> Result<(CookieJar, Json<Staff>), ApiError> {
    let email = text(input.email, 254);
    let password = match input.password {
        Field::Value(password) if !password.is_empty() => Some(password),
        _ => None,
    };
    let checks = [("email", email.is_some()), ("password", password.is_some())];
    let (Some(email), Some(password)) = (email, password) else {
        return Err(invalid_fields(&checks));
    };

    let row = sqlx::query!(
        "SELECT id, email, password_hash FROM users WHERE email = ?",
        email
    )
    .fetch_optional(&db)
    .await?;
    let stored = row
        .as_ref()
        .map_or_else(|| DUMMY_HASH.clone(), |row| row.password_hash.clone());
    // 照合は CPU を使うので、ほかのリクエストを止めないように別のスレッドで行う
    let matched = tokio::task::spawn_blocking(move || verify_password(&password, &stored))
        .await
        .expect("パスワードの照合が途中で落ちた");
    let Some(row) = row.filter(|_| matched) else {
        return Err(ApiError::Unauthorized);
    };

    end_session(&db, &jar).await?;
    let token = hex(&rand::random::<[u8; 32]>());
    let token_hash = digest(&token);
    sqlx::query!(
        "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, unixepoch() + ?)",
        token_hash,
        row.id,
        SESSION_SECONDS
    )
    .execute(&db)
    .await?;
    let staff = Staff {
        id: row.id,
        email: row.email,
    };
    Ok((jar.add(session_cookie(token)), Json(staff)))
}

pub async fn logout(
    State(db): State<SqlitePool>,
    jar: CookieJar,
) -> Result<(StatusCode, CookieJar), ApiError> {
    end_session(&db, &jar).await?;
    let jar = jar.remove(Cookie::build(SESSION).path("/"));
    Ok((StatusCode::NO_CONTENT, jar))
}

pub async fn me(staff: Staff) -> Json<Staff> {
    Json(staff)
}
