# 返信のメール。DB の表に積んで、同じプロセスのループで送る。
# FastAPI の BackgroundTasks はメモリの中にしかなく、再起動で消えるので使わない
import asyncio
import logging
import os
import smtplib
import time
from email.message import EmailMessage

from sqlmodel import Session, col, select

from app.db import engine
from app.models import MailJob, MailStatus

logger = logging.getLogger("uvicorn.error")

host = os.environ.get("SMTP_HOST", "127.0.0.1")
port = int(os.environ.get("SMTP_PORT", "2525"))
sender = os.environ.get("MAIL_FROM", "support@example.com")
retry_seconds = int(os.environ.get("MAIL_RETRY_MS", "60000")) / 1000
# 最初の1回と、再送3回
max_attempts = 4


def send(job: MailJob) -> None:
    message = EmailMessage()
    message["From"] = sender
    message["To"] = job.recipient
    # 件名は客の入力。改行があるとヘッダーに入れられないので、空白にまとめる
    message["Subject"] = " ".join(job.subject.split())
    message.set_content(job.body)
    with smtplib.SMTP(host, port, timeout=10) as smtp:
        smtp.send_message(message)


def deliver_due() -> None:
    due = select(MailJob).where(MailJob.status == MailStatus.pending).order_by(col(MailJob.id))
    with Session(engine) as session:
        while job := session.exec(due.where(MailJob.next_attempt_at <= time.time())).first():
            job.attempts += 1
            try:
                send(job)
                job.status = MailStatus.sent
            except Exception:
                logger.exception("mail job %s: %s 回目が失敗", job.id, job.attempts)
                job.next_attempt_at = time.time() + retry_seconds
                if job.attempts >= max_attempts:
                    job.status = MailStatus.failed
            session.commit()


async def run_worker() -> None:
    while True:
        try:
            # smtplib は待っている間スレッドを止めるので、イベントループの外で動かす
            await asyncio.to_thread(deliver_due)
        except Exception:
            logger.exception("mail worker")
        await asyncio.sleep(min(retry_seconds, 1))
