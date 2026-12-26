import { expect, test } from '@playwright/test'
import {
  accounts, apiAs, cell, createTicket, expectNotReloaded, login, markPage, open, row,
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
})
