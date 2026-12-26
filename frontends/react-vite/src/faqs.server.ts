import { data } from 'react-router'

// ビルドのときだけ動く。ブラウザに送るファイルには入らない
export async function fetchAtBuild<T>(path: string) {
  const response = await fetch(`${process.env.API_URL ?? 'http://127.0.0.1:3000'}${path}`)
  if (!response.ok) throw data(null, { status: response.status })
  return (await response.json()) as T
}
