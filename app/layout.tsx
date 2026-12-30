/* eslint-disable @next/next/no-html-link-for-pages */
import type { Metadata } from "next";
import AgeGate from "./age-gate";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://nouiki-lab.com"),
  title: {
    default: "脳イキ研究ノート",
    template: "%s | 脳イキ研究ノート",
  },
  description:
    "脳イキ音声やASMRを試したのに何も起きない、途中で冷める、怖くなった人のためのノート。体験談と研究を読んで、6つの止まり方に分けて整理しています。18歳以上向け。",
  robots: {
    index: true,
    follow: true,
  },
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: "脳イキ研究ノート",
    description: "脳イキを試して、立ち止まった夜に読むノート。何も感じない、途中で冷める、怖くなった時に。",
    images: ["/images/night-room.jpg"],
    locale: "ja_JP",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ja" suppressHydrationWarning>
      <head>
        {/* 確認済みの人には、描画前に年齢確認を隠す（一瞬見えるのを防ぐ） */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              'try{if(localStorage.getItem("nouiki-age-confirmed")==="yes")document.documentElement.setAttribute("data-age","ok")}catch(e){}',
          }}
        />
        {/* ボタン・リンクのクリックを /api/cta で数える。最初に来た参照元（note.com など）も添える */}
        <script dangerouslySetInnerHTML={{ __html: '(function(){try{var s=sessionStorage;if(!s.getItem("nl-src")){var h="";try{h=document.referrer?new URL(document.referrer).hostname:""}catch(e){}if(h===location.hostname)h="";s.setItem("nl-src",h||"direct")}}catch(e){}document.addEventListener("click",function(e){var t=e.target;var a=t&&t.closest?t.closest("[data-cta],a[href*=premium-guide],a[href*=deeps]"):null;if(!a||!navigator.sendBeacon)return;var src="";try{src=sessionStorage.getItem("nl-src")||""}catch(e){}navigator.sendBeacon("/api/cta",JSON.stringify({cta:a.getAttribute("data-cta")||"",href:a.getAttribute("href")||"",page:location.pathname,src:src}))},true)})();' }} />
      </head>
      <body>
        <div id="site-shell">
          <header className="site-header">
            <a className="brand" href="/">
              脳イキ研究ノート
              <small>調べて、分けて、書きとめる</small>
            </a>
            <nav aria-label="主要ナビゲーション">
              <a href="/about">このノートについて</a>
              <a href="/#types">6つの止まり方</a>
              <a href="/articles/f-09-safety">やめどき</a>
              <a href="/memo" data-cta="nav-next-mail">続きを受け取る</a>
            </nav>
          </header>
          {children}
          <AgeGate />
          <footer className="site-footer">
            <p>脳イキ研究ノート{"\u3000"}編集・調査 汐（セイ）</p>
            <nav className="footer-links" aria-label="サイト情報">
              <a href="/about">このノートについて</a>
              <a href="/evidence">参考にした研究</a>
              <a href="/disclaimer">免責事項</a>
              <a href="/privacy">個人情報の扱い</a>
              <a href="/contact">お問い合わせ</a>
              <a href="/sender">発行者情報</a>
            </nav>
          </footer>
        </div>
      </body>
    </html>
  );
}
