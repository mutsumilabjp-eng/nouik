/* eslint-disable @next/next/no-img-element */
import type { Metadata } from "next";
import { memoBox } from "../site";

const description =
  "何も起きなかった夜、途中で冷めた夜、怖くて止めた夜。昨日の止まり方を6つから1つ選ぶだけのメモです。メールで届きます。";

export const metadata: Metadata = {
  title: "昨日の状態を、1分で分けるメモ",
  description,
  alternates: { canonical: "/memo" },
  openGraph: {
    title: "昨日の状態を、1分で分けるメモ｜脳イキ研究ノート",
    description,
    type: "article",
    images: ["/images/notebook-window.jpg"],
  },
};

export default function MemoPage() {
  return (
    <>
      <section className="night">
        <div className="inner">
          <div>
            <p className="kicker">無料のメモ</p>
            <h1>何も起きなかった夜にも、止まった場所がある</h1>
            <p className="lead">
              感じなかったのか、怖くなったのか、確かめた瞬間に冷めたのか。どれも同じ「できなかった」に入れてしまうと、次に何を変えるかが決まりません。昨日の夜を6つの止まり方から1つ選ぶだけのメモを、メールで送ります。
            </p>
          </div>
          <figure>
            <img src="/images/notebook-window.jpg" alt="夜の窓辺に開いたノート" width={900} height={1200} />
          </figure>
        </div>
      </section>

      <main className="sheet">
        <div className="block-row">
          <div className="margin-note">届くもの</div>
          <div className="body">
            <p>1通目に、止まり方を選ぶメモが届きます。そのあと1日1通、止まり方ごとの話を全部で8通送ります。8通のあとは、新しい記事や詳細ガイドを出す時だけです。やり方を増やす話や、できた側の体験談は送りません。</p>
            <p>費用はかかりません。メールの下のリンクから、いつでも止められます。18歳未満の方は登録できません。</p>
          </div>
        </div>
        {memoBox("note")}
      </main>
    </>
  );
}
