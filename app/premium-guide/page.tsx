/* eslint-disable @next/next/no-html-link-for-pages, @next/next/no-img-element */
import type { Metadata } from "next";
import { premiumGuideUrl } from "../site";

const description =
  "何も感じない、途中で冷める、怖くなる。自分の止まり方を見分け、条件を一つずつ変えて比べるための考え方と記録用紙をまとめた詳細ガイドの紹介です。";

export const metadata: Metadata = {
  title: "詳細ガイドのこと",
  description,
  alternates: { canonical: "/premium-guide" },
  openGraph: {
    title: "詳細ガイドのこと｜脳イキ研究ノート",
    description,
    type: "article",
    images: ["/images/notebook-window.jpg"],
  },
};

const mainChapters: [string, string, string][] = [
  ["はじめに", "全部読まなくていいこと", "使う順にたどる段階の地図と、今日やることを1つに絞る方法。"],
  ["STEP 1", "止める線を先に確かめる", "中断と受診の目安を1ページに。頭痛、体の震え、眠れない時も含めています。"],
  ["基本の1回", "比べる前に、1回の形を決める", "準備、聞き方、時間配分、終え方、その場での記録。同じ形で2回試し、比べる基準にします。"],
  ["STEP 2", "18問で、いまの状態を見分ける", "6つの観察の軸と、2つの状態にまたがる時や決めきれない時の読み方。"],
  ["STEP 3", "状態ごとに、次の1回で変える条件を1つ選ぶ", "6つの状態それぞれに1ページ。冒頭だけ読めば次に変えるものが決まる形にしています。"],
  ["STEP 4", "同じ条件で3回比べる", "変えるのは1つだけ。基準の2回と比べ、6つの軸を0〜3点で付けて、結果を数で判断する方法。"],
  ["STEP 5", "結果から次を決める", "4週間動かない時の選び方と、状態が変わった時の移り方。"],
];

const references = [
  "扱う範囲と、約束しないこと",
  "「できた／できなかった」で見るのをやめる",
  "6つの観察の軸（詳しい説明）",
  "詳しい安全情報と、医療機関に相談する目安",
  "例として書いたケース3本",
  "困った時の質問16問",
  "情報の扱い方と更新の方針",
  "研究の背景と出典",
];

export default function PremiumGuidePage() {
  return (
    <>
      <section className="night">
        <div className="inner">
          <div>
            <p className="kicker">詳細ガイド</p>
            <h1>自分の止まり方を、落ち着いて確かめるための一冊</h1>
            <p className="lead">
              何も感じない、途中で冷める、少し反応すると怖くなる。そうした戸惑いを、強い言葉から離れて整理するために書いた読み物です。自分の状態を見分け、条件を一つずつ変えて比べるための考え方と、記録の残し方をまとめました。
            </p>
            <div className="hero-links">
              <a href="#toc">目次を見る</a>
              <a href="#sample">本文の一部を読む</a>
            </div>
          </div>
          <figure>
            <img src="/images/notebook-window.jpg" alt="夜の窓辺に開いたノート" width={900} height={1200} />
          </figure>
        </div>
      </section>

      <main className="sheet">
        <div className="block-row">
          <div className="margin-note">書いたきっかけ</div>
          <div className="body">
            <p>
              ノートの記事を書き進めるうち、「なぜそうなるのかは少し分かった。でも自分の場合にどう当てはめればいいのか迷う」という読者の姿が浮かぶようになりました。私は経験者ではないので、特別なコツは語れません。けれど、体験談や相談を読み比べて見えてきた、条件を混ぜずに振り返る考え方と、無理をせず立ち止まるための目安なら形にできる。そう考えてまとめたのが、このガイドです。
            </p>
            <p>
              記事に書いているのは、なぜそうなるのか、自分はどの状態に近いのか、いつやめるか、までです。ガイドには、その先の「次の1回で何をどう変え、どう比べて、どう決めるか」を書きました。
            </p>
          </div>
        </div>

        <div className="block-row" id="toc">
          <div className="margin-note">目次</div>
          <div className="body">
            <p className="chapter-group">本編{"\u3000"}使う順にたどる段階</p>
            {mainChapters.map(([no, title, text]) => (
              <div className="chapter" key={no}>
                <span className="no">{no}</span>
                <span className="t">{title}</span>
                <span className="d">{text}</span>
              </div>
            ))}
            <p className="chapter-group">必要な人だけ読む参考資料</p>
            <ol className="toc">
              {references.map((item) => (
                <li key={item}>
                  <span className="t" style={{ display: "block", padding: "0.7rem 0 0.7rem 2.2rem" }}>
                    {item}
                  </span>
                </li>
              ))}
            </ol>
            <p className="chapter-group">記入用の別紙4点</p>
            <p>いまの状態を見分けるシート（18問）、3回を比べるシート、1回ごとの記録シート、判定から試し始めるまでの流れ図。</p>
          </div>
        </div>

        <div className="block-row" id="sample">
          <div className="margin-note">
            本文から
            <br />
            「はじめに」の終わり
          </div>
          <div className="body">
            <div className="sample">
              <p>
                このガイドで繰り返し出てくる原則は、一度に1つだけ変える、です。これは検証の進め方だけでなく、このガイドの使い方そのものにも当てはまります。
              </p>
              <p>今日やることを1つだけ決めてください。</p>
              <p>
                まだ基準回がなければ、「基本の1回」を1回。まだ現在地判定をしていなければ、STEP2の18問を1つ。判定は済んでいて、まだ検証を始めていなければ、STEP3の主TYPEページで変更候補を1つ選ぶ。すでに検証中なら、次の1回を記録シートに書く。
              </p>
              <p>全部を一度にやろうとしなくてかまいません。何か1つだけ。それで十分です。</p>
            </div>
          </div>
        </div>

        <div className="block-row">
          <div className="margin-note">向いていない人</div>
          <div className="body">
            <p>
              すぐに強い感覚を得たい方や、試せば結果が出るやり方だけを求めている方には向きません。ここにあるのは体験を約束する手順ではなく、自分の状態を見分けるための整理の仕方です。
            </p>
            <p>刺激の強い表現や、没入できる読み物を期待している方にも合わないと思います。ノートの記事と同じく、露骨な言い回しは使っていません。</p>
            <p>
              いま体調を崩している方、痛みや強い不安、眠れない状態が続いている方、18歳未満の方にはおすすめしません。まず体を休めることを優先してください。
            </p>
          </div>
        </div>

        <div className="block-row">
          <div className="margin-note">お求めについて</div>
          <div className="body">
            <div className="spec">本編と参考資料{"\u3000"}約39,000文字＋記入用の別紙4点{"\u3000"}／{"\u3000"}5,980円{"\u3000"}／{"\u3000"}18歳以上の方へ{"\u3000"}／{"\u3000"}販売は外部サイト（deeps.me）</div>
            <p>特定の体験や結果を約束するものではありません。急いで決めるものでもないので、気になった時に販売ページを確かめてみてください。</p>
            <p>
              <a className="button" href={premiumGuideUrl} data-cta="premium-guide-deeps" rel="noopener">
                deeps.me で詳細ガイドを見る
              </a>
            </p>
            <p className="fine">
              先に、昨日の状態だけ分けてみたい方は<a href="/#memo">1分で分けるメモ</a>から。
            </p>
          </div>
        </div>
      </main>
    </>
  );
}
