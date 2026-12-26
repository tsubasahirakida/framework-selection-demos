import { expect, test } from '@playwright/test'
import {
  apiAs, cell, createTicket, expectNotReloaded, markPage, open, openStaff, row, select,
} from './helpers.ts'

test.describe('変更1: 優先度', () => {
  test('一覧に優先度の列がある', async ({ page }) => {
    const ticket = await createTicket()
    await openStaff(page, '/tickets')
    await expect(page.getByRole('columnheader', { name: '優先度' })).toBeVisible()
    await expect(cell(page, ticket.subject, '中')).toBeVisible()
  })

  test('1件の画面で選ぶと、その場で保存される。一覧も新しい', async ({ page }) => {
    const ticket = await createTicket()
    const api = await apiAs()
    await openStaff(page, '/tickets')
    await markPage(page)
    await page.getByRole('link', { name: ticket.subject }).click()
    await expect(select(page, '優先度')).toHaveValue('normal')
    await select(page, '優先度').selectOption({ label: '高' })
    await expect.poll(async () => (await api.ticket(ticket.id)).priority).toBe('high')
    await expect(select(page, '優先度')).toHaveValue('high')
    await page.getByRole('link', { name: '一覧へ戻る' }).click()
    await expect(cell(page, ticket.subject, '高')).toBeVisible()
    await expectNotReloaded(page)
    await open(page, `/tickets/${ticket.id}`)
    await expect(select(page, '優先度')).toHaveValue('high')
  })

  test('絞り込みは ?priority= に持つ。status と組み合わせ、直接開いても、戻るボタンでも合う', async ({ page }) => {
    const normal = await createTicket()
    const high = await createTicket()
    await (await apiAs()).patch(high.id, { priority: 'high' })
    const onlyHigh = async () => {
      await expect(select(page, '優先度')).toHaveValue('high')
      await expect(row(page, high.subject)).toBeVisible()
      await expect(row(page, normal.subject)).toHaveCount(0)
    }

    await openStaff(page, '/tickets')
    await select(page, '状態').selectOption({ label: '未対応' })
    await expect(page).toHaveURL(/status=open/)
    await select(page, '優先度').selectOption({ label: '高' })
    await expect(page).toHaveURL(/priority=high/)
    await expect(page).toHaveURL(/status=open/)
    await onlyHigh()

    await page.goBack()
    await expect(page).not.toHaveURL(/priority=/)
    await expect(select(page, '優先度')).toHaveValue('')
    await expect(select(page, '状態')).toHaveValue('open')
    await expect(row(page, normal.subject)).toBeVisible()

    await open(page, '/tickets?priority=high')
    await onlyHigh()
  })
})
