use sqlx::SqlitePool;
use sqlx::sqlite::{SqliteConnectOptions, SqliteJournalMode};

pub async fn open(path: &str) -> Result<SqlitePool, sqlx::Error> {
    let options = SqliteConnectOptions::new()
        .filename(path)
        .create_if_missing(true)
        .journal_mode(SqliteJournalMode::Wal)
        .foreign_keys(true);
    let db = SqlitePool::connect_with(options).await?;
    // migrations/ の SQL はバイナリに埋め込まれ、まだのものだけ順に実行される
    sqlx::migrate!().run(&db).await?;
    Ok(db)
}
