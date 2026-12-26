import { expect, test } from '@playwright/test'
import { apiFaq, open, recordErrors } from './helpers.ts'

test.describe('最初の版: FAQ', () => {
  test('一覧から1件へ移ると、題と本文が出る', async ({ page }) => {
    const faq = await apiFaq('password-reset')
    await open(page, '/faqs')
    await page.getByRole('link', { name: faq.title }).click()
    await expect(page).toHaveURL(/\/faqs\/password-reset\/?$/)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(faq.title)
    await expect(page.getByText(faq.body)).toBeVisible()
  })

  test('URL を直接開いても出る', async ({ page }) => {
    const faq = await apiFaq('delete-account')
    const errors = recordErrors(page)
    await open(page, '/faqs/delete-account')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(faq.title)
    await expect(page.getByText(faq.body)).toBeVisible()
    await open(page, '/faqs')
    expect(errors).toEqual([])
  })

  test('ない slug は「見つかりません」', async ({ page }) => {
    await open(page, '/faqs/no-such-faq')
    await expect(page.getByText('見つかりません')).toBeVisible()
  })
})
