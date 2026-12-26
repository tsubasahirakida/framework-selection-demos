import { expect, test } from '@playwright/test'
import { apiFaq } from './helpers.ts'

test.describe('変更3: JavaScript なしで読める', () => {
  test.use({ javaScriptEnabled: false })

  test('FAQ の1件は、題と本文と <title> が HTML に入っている', async ({ page, request }) => {
    for (const slug of ['password-reset', 'delete-account']) {
      const faq = await apiFaq(slug)
      await page.goto(`/faqs/${slug}`)
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(faq.title)
      await expect(page.getByText(faq.body)).toBeVisible()
      await expect(page).toHaveTitle(new RegExp(faq.title))
      const source = await (await request.get(`/faqs/${slug}`)).text()
      expect(source).toContain(faq.body)
      expect(source).toMatch(new RegExp(`<title[^>]*>[^<]*${faq.title}`))
    }
  })

  test('FAQ の一覧も HTML に入っている', async ({ page }) => {
    const faq = await apiFaq('password-reset')
    await page.goto('/faqs')
    await expect(page.getByRole('link', { name: faq.title })).toBeVisible()
  })

  test('ない slug は HTTP の 404', async ({ request }) => {
    expect((await request.get('/faqs/no-such-faq')).status()).toBe(404)
  })
})
