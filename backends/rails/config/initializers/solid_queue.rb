# Solid Queue は、実行中に強制終了されたジョブを自動でやり直さない（失敗として残す）。
# この約束では再起動後も送るので、起動時に取り出されたままのジョブを戻す。
# プロセスが1つの構成が前提。2つ以上で動かすと、実行中のジョブまで戻してしまう
SolidQueue.on_start { SolidQueue::ClaimedExecution.find_each(&:release) }
