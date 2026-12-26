# 重い処理を同じプロセスで呼ぶと、ほかのリクエストはどれだけ待つか
# 使い方: backends/fastapi の .venv を作ってから、リポジトリのルートで実行する
#   backends/fastapi/.venv/bin/python chapters/fastapi/blocking.py
import asyncio
import socket
import threading
import time

import httpx
import uvicorn
from fastapi import FastAPI

app = FastAPI()


def heavy() -> None:
    # 1秒かかり、await できないライブラリの呼び出しの代わり
    time.sleep(1)


def compute() -> None:
    # Python のコードで計算し続ける処理。GIL を持ったまま動く
    total = 0
    for i in range(20_000_000):
        total += i


@app.get("/def")
def in_threadpool() -> None:
    heavy()


@app.get("/async-def")
async def on_event_loop() -> None:
    heavy()


@app.get("/compute")
def compute_in_threadpool() -> None:
    compute()


@app.get("/ping")
async def ping() -> None:
    return None


async def measure(base: str, path: str, count: int) -> None:
    async with httpx.AsyncClient(base_url=base, timeout=30) as client:
        start = time.perf_counter()
        calls = [asyncio.create_task(client.get(path)) for _ in range(count)]
        await asyncio.sleep(0.1)
        # 重い処理が動いている間に、何もしない /ping を20回呼ぶ
        pings = []
        for _ in range(20):
            ping_start = time.perf_counter()
            await client.get("/ping")
            pings.append(time.perf_counter() - ping_start)
        await asyncio.gather(*calls)
        total = time.perf_counter() - start
    print(f"{path:11} {count}件が全部終わるまで {total:.1f} 秒 / /ping の最も遅い回 {max(pings) * 1000:.0f} ミリ秒")


def main() -> None:
    sock = socket.socket()
    sock.bind(("127.0.0.1", 0))
    server = uvicorn.Server(uvicorn.Config(app, log_level="warning"))
    thread = threading.Thread(target=server.run, kwargs={"sockets": [sock]})
    thread.start()
    while not server.started:
        time.sleep(0.05)
    base = f"http://127.0.0.1:{sock.getsockname()[1]}"
    for path, count in [("/def", 5), ("/async-def", 5), ("/compute", 1), ("/compute", 5)]:
        asyncio.run(measure(base, path, count))
    server.should_exit = True
    thread.join()


main()
