import { expect, test } from '@playwright/test'
import {
  apiAs, cell, createTicket, expectNotReloaded, markPage, open, openStaff, row, select, unique,
} from './helpers.ts'

test.describe('最初の版: 問い合わせを作る', () => {
  test('送信すると「受け付けました」', async ({ page }) => {
    const subject = unique('フォームから')
    await open(page, '/contact')
    await page.getByLabel('件名').fill(subject)
    await page.getByLabel('メールアドレス').fill('customer@example.com')
    await page.getByLabel('内容').fill('本文です')
    await page.getByRole('button', { name: '送信' }).click()
    await expect(page.getByText('受け付けました')).toBeVisible()
    const list = await (await apiAs()).list()
    expect(list.map((ticket) => ticket.subject)).toContain(subject)
  })

  test('不正な項目は、項目ごとに role=alert', async ({ page }) => {
    await open(page, '/contact')
    await page.getByLabel('メールアドレス').fill('not-an-email')
    await page.getByLabel('内容').fill('本文です')
    await page.getByRole('button', { name: '送信' }).click()
    await expect(page.getByRole('alert').filter({ hasText: '件名' })).toBeVisible()
    await expect(page.getByRole('alert').filter({ hasText: 'メールアドレス' })).toBeVisible()
    await expect(page.getByRole('alert').filter({ hasText: '内容' })).toHaveCount(0)
    await expect(page.getByLabel('内容')).toHaveValue('本文です')
  })
})

test.describe('最初の版: 一覧と1件', () => {
  test('一覧に件名と状態が出て、1件へ移れる', async ({ page }) => {
    const ticket = await createTicket(undefined, '最初の本文')
    await openStaff(page, '/tickets')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('問い合わせ一覧')
    await expect(cell(page, ticket.subject, '未対応')).toBeVisible()
    await page.getByRole('link', { name: ticket.subject }).click()
    await expect(page).toHaveURL(new RegExp(`/tickets/${ticket.id}$`))
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(ticket.subject)
    await expect(page.getByTestId('messages')).toContainText('最初の本文')
  })

  test('状態の絞り込みは ?status= に持つ。直接開いても、戻るボタンでも合う', async ({ page }) => {
    const opened = await createTicket()
    const closed = await createTicket()
    await (await apiAs()).patch(closed.id, { status: 'closed' })
    const onlyClosed = async () => {
      await expect(select(page, '状態')).toHaveValue('closed')
      await expect(row(page, closed.subject)).toBeVisible()
      await expect(row(page, opened.subject)).toHaveCount(0)
    }

    await openStaff(page, '/tickets')
    await expect(row(page, opened.subject)).toBeVisible()
    await select(page, '状態').selectOption({ label: '完了' })
    await expect(page).toHaveURL(/\?status=closed$/)
    await onlyClosed()

    await page.goBack()
    await expect(page).toHaveURL(/\/tickets$/)
    await expect(select(page, '状態')).toHaveValue('')
    await expect(row(page, opened.subject)).toBeVisible()

    await open(page, '/tickets?status=closed')
    await onlyClosed()

    await select(page, '状態').selectOption({ label: 'すべて' })
    await expect(page).toHaveURL(/\/tickets$/)
    await expect(row(page, opened.subject)).toBeVisible()
  })

  test('一覧は新しい順', async ({ page }) => {
    const older = await createTicket()
    const newer = await createTicket()
    await openStaff(page, '/tickets')
    await expect(row(page, older.subject)).toBeVisible()
    const rows = await page.getByRole('row').allTextContents()
    const position = (subject: string) => rows.findIndex((text) => text.includes(subject))
    expect(position(newer.subject)).toBeLessThan(position(older.subject))
  })

  test('受付日時は日本時間で、開いたときにエラーが出ない', async ({ page }) => {
    const ticket = await createTicket()
    // ないページや未ログインでブラウザが出す、通信の失敗の表示は数えない
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (message) => {
      if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) errors.push(message.text())
    })

    await openStaff(page, '/tickets')
    const time = new Intl.DateTimeFormat('ja-JP', { timeZone: 'Asia/Tokyo', hour: 'numeric', minute: '2-digit' })
    await expect(row(page, ticket.subject)).toContainText(time.format(new Date(ticket.createdAt)))
    for (const path of [`/tickets/${ticket.id}`, '/faqs', '/faqs/password-reset', '/contact']) await open(page, path)
    expect(errors).toEqual([])
  })

  test('返信すると、読み込み直さずに本文と状態が新しくなる。一覧も新しい', async ({ page }) => {
    const ticket = await createTicket()
    await openStaff(page, '/tickets')
    await markPage(page)
    await page.getByRole('link', { name: ticket.subject }).click()
    const reply = page.getByRole('textbox', { name: '返信' })
    await reply.fill('確認して折り返します')
    await page.getByRole('button', { name: '返信する' }).click()
    await expect(page.getByTestId('messages')).toContainText('確認して折り返します')
    await expect(page.getByTestId('ticket-status')).toHaveText('回答済み')
    await expect(reply).toHaveValue('')
    await page.getByRole('link', { name: '一覧へ戻る' }).click()
    await expect(cell(page, ticket.subject, '回答済み')).toBeVisible()
    await expectNotReloaded(page)
  })

  test('空の返信は role=alert', async ({ page }) => {
    const ticket = await createTicket()
    await openStaff(page, `/tickets/${ticket.id}`)
    await page.getByRole('button', { name: '返信する' }).click()
    await expect(page.getByRole('alert').filter({ hasText: '返信' })).toBeVisible()
    await expect(page.getByTestId('ticket-status')).toHaveText('未対応')
  })

  test('「完了にする」で状態が変わる', async ({ page }) => {
    const ticket = await createTicket()
    await openStaff(page, `/tickets/${ticket.id}`)
    await markPage(page)
    await page.getByRole('button', { name: '完了にする' }).click()
    await expect(page.getByTestId('ticket-status')).toHaveText('完了')
    await expectNotReloaded(page)
  })

  test('ない id は「見つかりません」', async ({ page }) => {
    await openStaff(page, '/tickets/999999999')
    await expect(page.getByText('見つかりません')).toBeVisible()
  })

  test('件名に書かれた HTML は、文字のまま表示する', async ({ page }) => {
    const ticket = await createTicket(unique('<img src=x onerror="window.injected=1">'))
    await openStaff(page, `/tickets/${ticket.id}`)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(ticket.subject)
    expect(await page.evaluate(() => 'injected' in window)).toBe(false)
  })
})
