import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "問い合わせ管理",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ja">
      <body>
        <nav>
          <Link href="/faqs">よくある質問</Link> <Link href="/contact">問い合わせる</Link>{" "}
          <Link href="/tickets">対応画面</Link>
        </nav>
        <main>{children}</main>
      </body>
    </html>
  );
}
