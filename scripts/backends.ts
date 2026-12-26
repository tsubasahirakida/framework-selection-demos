// 実装ごとの起動のしかた。実装を足すときは、ここに1行足す
export const backends: Record<string, { directory: string; install: string; typecheck: string; start: string }> = {
  plain: {
    directory: 'backends/plain',
    install: 'npm ci',
    typecheck: 'npm run typecheck',
    start: 'node src/main.ts',
  },
}
