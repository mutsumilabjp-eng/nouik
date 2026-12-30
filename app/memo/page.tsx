/* eslint-disable @next/next/no-img-element */
import type { Metadata } from "next";
import { nextMailBox } from "../site";

const description = "新しい記事か、有料の読み物を出す時だけ届くメールです。今夜試して止まった所の続きを書いたら、一番先に送ります。無料で、いつでも止められます。";

// 過去のnoteからリンクされているので、URLは /memo のまま使う。
export const metadata: Metadata = {
  title: "続きは、メールで先に届く",
  description,
  alternates: { canonical: "/memo" },
  openGraph: {
    title: "続きは、メールで先に届く｜脳イキ研究ノート",
    description,
    type: "article",
    images: ["/images/notebook-window.jpg"],
  },
};

export default function NextMailPage() {
  return (
    <>
      <section className="night">
        <div className="inner">
          <div>
            <p className="kicker">18歳以上の方へ</p>
            <h1>止まった夜の、続きを送ります</h1>
            <p className="lead">
              試したのに、途中で止まった。その先を書いた記事ができたら、メールで知らせます。
            </p>
          </div>
          <figure>
            <img src="/images/notebook-window.jpg" alt="夜の窓辺に開いたノート" width={900} height={1200} />
          </figure>
        </div>
      </section>

      <main className="sheet">{nextMailBox("page")}</main>
    </>
  );
}
