use std::error::Error;
use std::sync::Arc;
use std::time::Duration;

use lettre::message::Mailbox;
use lettre::message::header::ContentType;
use lettre::{AsyncSmtpTransport, AsyncTransport, Message, Tokio1Executor};
use sqlx::{SqliteConnection, SqlitePool};
use tokio::sync::Notify;

// 最初の1回と、再送3回
const MAX_ATTEMPTS: i64 = 4;

type Transport = AsyncSmtpTransport<Tokio1Executor>;

pub struct Config {
    pub host: String,
    pub port: u16,
    pub from: String,
    pub retry: Duration,
}

struct Job {
    id: i64,
    recipient: String,
    subject: String,
    body: String,
    attempts: i64,
}

/// ハンドラから、送る係を起こすための取っ手
#[derive(Clone)]
pub struct Mailer {
    wake: Arc<Notify>,
}

impl Mailer {
    pub fn wake(&self) {
        self.wake.notify_one();
    }
}

/// 返信の保存と同じトランザクションで呼ぶ
pub async fn enqueue(
    tx: &mut SqliteConnection,
    recipient: &str,
    subject: &str,
    body: &str,
) -> Result<(), sqlx::Error> {
    sqlx::query!(
        "INSERT INTO mail_jobs (recipient, subject, body, next_attempt_at)
         VALUES (?, ?, ?, CAST(unixepoch('subsec') * 1000 AS INTEGER))",
        recipient,
        subject,
        body
    )
    .execute(tx)
    .await?;
    Ok(())
}

/// 送る係を1つだけ裏で動かす。1つだけなので、同じジョブを同時には送らない
pub fn start(db: SqlitePool, config: Config) -> Result<Mailer, Box<dyn Error>> {
    let transport = Transport::builder_dangerous(config.host)
        .port(config.port)
        .timeout(Some(Duration::from_secs(10)))
        .build();
    let from: Mailbox = config.from.parse()?;
    let wake = Arc::new(Notify::new());
    let mailer = Mailer { wake: wake.clone() };
    let interval = config.retry.min(Duration::from_secs(1));

    tokio::spawn(async move {
        loop {
            // 起動の直後にも通るので、再起動の前に残ったジョブはここで拾う
            if let Err(error) = send_due(&db, &transport, &from, config.retry).await {
                eprintln!("{error}");
            }
            // 起こされるか、再送の時刻を見直す間隔がたつまで待つ
            let _ = tokio::time::timeout(interval, wake.notified()).await;
        }
    });
    Ok(mailer)
}

async fn send_due(
    db: &SqlitePool,
    transport: &Transport,
    from: &Mailbox,
    retry: Duration,
) -> Result<(), sqlx::Error> {
    while let Some(job) = next_job(db).await? {
        let attempts = job.attempts + 1;
        match deliver(transport, from, &job).await {
            Ok(()) => {
                sqlx::query!(
                    "UPDATE mail_jobs SET status = 'sent', attempts = ? WHERE id = ?",
                    attempts,
                    job.id
                )
                .execute(db)
                .await?;
            }
            Err(error) => {
                eprintln!("mail job {}: {attempts} 回目が失敗: {error}", job.id);
                let status = if attempts >= MAX_ATTEMPTS {
                    "failed"
                } else {
                    "pending"
                };
                let retry_ms = retry.as_millis() as i64;
                sqlx::query!(
                    "UPDATE mail_jobs SET status = ?, attempts = ?,
                       next_attempt_at = CAST(unixepoch('subsec') * 1000 AS INTEGER) + ?
                     WHERE id = ?",
                    status,
                    attempts,
                    retry_ms,
                    job.id
                )
                .execute(db)
                .await?;
            }
        }
    }
    Ok(())
}

async fn next_job(db: &SqlitePool) -> Result<Option<Job>, sqlx::Error> {
    sqlx::query_as!(
        Job,
        "SELECT id, recipient, subject, body, attempts FROM mail_jobs
         WHERE status = 'pending'
           AND next_attempt_at <= CAST(unixepoch('subsec') * 1000 AS INTEGER)
         ORDER BY id LIMIT 1"
    )
    .fetch_optional(db)
    .await
}

async fn deliver(
    transport: &Transport,
    from: &Mailbox,
    job: &Job,
) -> Result<(), Box<dyn Error + Send + Sync>> {
    let message = Message::builder()
        .from(from.clone())
        .to(job.recipient.parse()?)
        .subject(&job.subject)
        .header(ContentType::TEXT_PLAIN)
        .body(job.body.clone())?;
    transport.send(message).await?;
    Ok(())
}
