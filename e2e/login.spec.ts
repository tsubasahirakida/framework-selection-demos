import { expect, test, type Request } from '@playwright/test'
import {
  accounts, apiAs, cell, createTicket, expectNotReloaded, login, markPage, open, recordBodies, replay, row,
} from './helpers.ts'

test.describe('変更2: ログイン', () => {
  test('ログインしていないと /login へ移る', async ({ page }) => {
    const ticket = await createTicket()
    for (const path of ['/tickets', `/tickets/${ticket.id}`]) {
      await open(page, path)
      await expect(page).toHaveURL(/\/login$/)
    }
  })

  test('ログインしていないときに受け取る応答に、件名がない', async ({ page, request }) => {
    const ticket = await createTicket()
    const received: Promise<string>[] = []
    page.on('response', (response) => received.push(response.text().catch(() => '')))
    for (const path of ['/tickets', `/tickets/${ticket.id}`]) {
      // リダイレクトを追わない応答と、ブラウザが受け取るすべての応答を見る
      expect(await (await request.get(path, { maxRedirects: 0 })).text()).not.toContain(ticket.subject)
      await open(page, path)
    }
    expect(received.length).toBeGreaterThan(0)
    for (const body of await Promise.all(received)) expect(body).not.toContain(ticket.subject)
  })

  test('パスワードが違うと role=alert。合えば一覧へ', async ({ page }) => {
    await open(page, '/login')
    await page.getByLabel('メールアドレス').fill(accounts.alice.email)
    await page.getByLabel('パスワード').fill('wrong')
    await page.getByRole('button', { name: 'ログイン', exact: true }).click()
    await expect(page.getByRole('alert').filter({ hasText: 'パスワード' })).toBeVisible()
    await expect(page).toHaveURL(/\/login$/)
    // 失敗のあとに入力が残るかは約束にないので、両方を入れ直す
    await page.getByLabel('メールアドレス').fill(accounts.alice.email)
    await page.getByLabel('パスワード').fill(accounts.alice.password)
    await page.getByRole('button', { name: 'ログイン', exact: true }).click()
    await expect(page).toHaveURL(/\/tickets$/)
  })

  test('ログアウトすると /login へ。戻るボタンでも件名が出ない', async ({ page }) => {
    const ticket = await createTicket()
    await login(page)
    await expect(row(page, ticket.subject)).toBeVisible()
    await page.getByRole('button', { name: 'ログアウト' }).click()
    await expect(page).toHaveURL(/\/login$/)
    await page.goBack()
    await expect(page).toHaveURL(/\/login$/)
    await expect(page.getByText(ticket.subject)).toHaveCount(0)
    await open(page, '/tickets')
    await expect(page).toHaveURL(/\/login$/)
  })

  test('途中でセッションが切れたら、次の画面の移動で /login へ', async ({ page, context }) => {
    const ticket = await createTicket()
    await login(page)
    await expect(row(page, ticket.subject)).toBeVisible()
    await context.clearCookies()
    await page.getByRole('link', { name: ticket.subject }).click()
    await expect(page).toHaveURL(/\/login$/)
  })

  test('自分が担当する、担当を外す', async ({ page }) => {
    const ticket = await createTicket()
    const api = await apiAs('alice')
    await login(page)
    await expect(cell(page, ticket.subject, '未担当')).toBeVisible()
    await markPage(page)
    await page.getByRole('link', { name: ticket.subject }).click()
    await expect(page.getByTestId('ticket-assignee')).toHaveText('未担当')
    await page.getByRole('button', { name: '自分が担当する' }).click()
    await expect(page.getByTestId('ticket-assignee')).toHaveText('自分')
    expect((await api.ticket(ticket.id)).assigneeId).toBe(api.id)
    await page.getByRole('link', { name: '一覧へ戻る' }).click()
    await expect(cell(page, ticket.subject, '自分')).toBeVisible()
    await page.getByRole('link', { name: ticket.subject }).click()
    await page.getByRole('button', { name: '担当を外す' }).click()
    await expect(page.getByTestId('ticket-assignee')).toHaveText('未担当')
    expect((await api.ticket(ticket.id)).assigneeId).toBeNull()
    await expectNotReloaded(page)
  })

  test('他人の担当は、一覧に出ず、開くと「見つかりません」', async ({ page }) => {
    const ticket = await createTicket()
    const other = await createTicket()
    const bob = await apiAs('bob')
    await bob.patch(ticket.id, { assigneeId: bob.id })
    await login(page)
    await expect(row(page, other.subject)).toBeVisible()
    await expect(row(page, ticket.subject)).toHaveCount(0)
    await open(page, `/tickets/${ticket.id}`)
    await expect(page.getByText('見つかりません')).toBeVisible()
    await expect(page.getByText(ticket.subject)).toHaveCount(0)
  })

  test('担当者に返した応答を、ほかの人に使い回さない', async ({ page, browser, baseURL }) => {
    const ticket = await createTicket()
    const alice = await apiAs('alice')
    await alice.patch(ticket.id, { assigneeId: alice.id })
    const paths = ['/tickets', `/tickets/${ticket.id}`]
    // 先に担当者が開いて、サーバや中継に応答を持たせる
    await login(page)
    await expect(row(page, ticket.subject)).toBeVisible()
    await open(page, paths[1])
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(ticket.subject)

    for (const name of [undefined, 'bob'] as const) {
      const context = await browser.newContext({ baseURL })
      const other = await context.newPage()
      // ログインの直後に受け取るデータも見る
      const bodies = recordBodies(other)
      if (name) await login(other, name)
      for (const path of paths) {
        // JavaScript が動く前の HTML と、ブラウザが受け取るすべての応答を見る
        expect(await (await context.request.get(path)).text()).not.toContain(ticket.subject)
        await open(other, path)
      }
      for (const body of await bodies()) expect(body).not.toContain(ticket.subject)
      await context.close()
    }
  })

  test('画面が送る状態の変更は、別オリジンからは通らない', async ({ page, request, baseURL }) => {
    const ticket = await createTicket()
    const api = await apiAs('alice')
    const origin = new URL(baseURL!).origin
    await login(page)
    await open(page, `/tickets/${ticket.id}`)

    // 画面の操作で送られた、GET 以外のリクエストを記録する
    const sent: Request[] = []
    page.on('request', (item) => {
      if (!['GET', 'HEAD', 'OPTIONS'].includes(item.method()) && item.url().startsWith(origin)) sent.push(item)
    })
    await page.getByRole('textbox', { name: '返信' }).fill('画面から送った返信')
    await page.getByRole('button', { name: '返信する' }).click()
    await expect(page.getByTestId('ticket-status')).toHaveText('回答済み')
    await page.getByRole('button', { name: '完了にする' }).click()
    await expect(page.getByTestId('ticket-status')).toHaveText('完了')
    expect(sent.length).toBeGreaterThan(0)

    const state = async () => {
      const { status, messages } = await api.ticket(ticket.id)
      return { status, messages: messages!.length }
    }
    await api.patch(ticket.id, { status: 'open' })
    const before = await state()

    // 同じ Cookie のまま、別のサイトから送られた形にする
    for (const item of sent) await replay(request, item, 'https://evil.example', 'cross-site')
    expect(await state()).toEqual(before)

    // 送り直しの形が壊れていて通ったのではないことを、元の形で確かめる
    for (const item of sent) await replay(request, item, origin, 'same-origin')
    await expect.poll(state).toEqual({ status: 'closed', messages: before.messages + 1 })
  })
})
