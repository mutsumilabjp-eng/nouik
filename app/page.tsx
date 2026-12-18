/* eslint-disable @next/next/no-html-link-for-pages, @next/next/no-img-element */
import { memoBox, tocList, typeOrder } from "./site";

export default function Home() {
  return (
    <>
      <section className="night">
        <div className="inner">
          <div>
            <p className="kicker">18歳以上の方へ{"\u3000"}成人向けの読み物です</p>
            <h1>脳イキを試して、立ち止まった夜に読むノート</h1>
            <p className="lead">
              音声やASMRを試したのに何も起きなかった。途中で急に冷めた。少し反応したら怖くなった。検索しても強い言葉ばかりで疲れてしまった人のために、体験談や相談、周辺の研究を読んで整理しています。
            </p>
            <div className="hero-links">
              <a className="button" href="#types">
                昨日の止まり方から選ぶ
              </a>
              <a href="#about">このノートについて</a>
            </div>
          </div>
          <figure>
            <img src="/images/night-room.jpg" alt="灯りを落とした夜の寝室" width={1200} height={1500} />
          </figure>
        </div>
      </section>

      <main className="sheet">
        <div className="block-row" id="types">
          <figure className="wide-photo">
            <img src="/images/earphones-sheets.jpg" alt="白いシーツの上に置かれたイヤホン" width={1200} height={800} />
          </figure>
          <div className="margin-note">6つの止まり方</div>
          <div className="body">
            <h2>昨日はどこで止まりましたか</h2>
            <p>「できない」と一言でまとめると、次に何を見ればいいかが分からなくなります。近いものから読んでください。</p>
            {tocList(typeOrder)}
            <p className="fine">
              どれにも決めきれない時は、<a href="/articles/f-13-hub-cannot">「できない」を6つに分けて見直す記事</a>から。
            </p>
          </div>
        </div>

        <div className="block-row">
          <div className="margin-note">はじめて読むなら</div>
          <div className="body">
            <h2>言葉の意味と、本当かどうか</h2>
            {tocList(["F15", "F01", "F16", "F14", "F17", "F02", "F04"])}
          </div>
        </div>

        <div className="block-row" id="about">
          <div className="margin-note">
            このノートについて
            <br />
            汐（セイ）
          </div>
          <div className="body split">
            <img src="/images/notebook-window.jpg" alt="夜の窓辺に開いたノート" width={900} height={1200} />
            <div>
              <p>
                編集と調査を担当している汐（セイ）です。私自身は、脳イキを経験したことがありません。最初に調べた時、目に入るのは強い表現の成功談ばかりで、何も感じなかった人や怖くなった人の言葉がほとんど見当たらないことに引っかかりました。
              </p>
              <p>
                それから個人の体験談や相談の記録、ASMRなど音への反応を扱った研究を読み集め、どんな場面で止まりやすいのかを少しずつ書きとめてきました。誰かの感覚を採点するための場所ではありません。自分の戸惑いを、落ち着いて言葉にするためのノートです。
              </p>
              <p>
                <a href="/about">汐と、このノートの方針</a>
              </p>
            </div>
          </div>
        </div>

        <div className="block-row">
          <div className="margin-note">メモ</div>
          <div className="body">{memoBox("top")}</div>
        </div>

        <div className="block-row" id="safety">
          <div className="margin-note">やめどき</div>
          <div className="body split">
            <img src="/images/bedside-lamp.jpg" alt="枕元の小さな灯り" width={900} height={1200} />
            <div>
              <h2>怖くなったら、続けなくていい</h2>
              <p>
                聞いている最中やあとに、気分の悪さ、痛み、強い不安、眠れない状態が続くなら、その日はそこで止めてください。反応を確かめることより、体調と睡眠の方がずっと大事です。
                <a href="/articles/f-09-safety">止める目安と、相談先</a>
              </p>
            </div>
          </div>
        </div>

        <div className="block-row">
          <div className="margin-note">詳細ガイド</div>
          <div className="body">
            <p>
              記事を読んで、自分の場合はどこで止まっているのかをもう少し確かめたくなった方には、条件を一つずつ変えて比べる考え方と記録の残し方をまとめた
              <a href="/premium-guide">詳細ガイド</a>
              もあります。急いで手に取るものではないので、気になった時にのぞいてみてください。
            </p>
          </div>
        </div>

        <script
          type="application/ld+json"
          suppressHydrationWarning
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "WebSite",
              name: "脳イキ研究ノート",
              description:
                "脳イキ音声やASMRを試して何も起きない、途中で冷める、怖くなった人のために、体験談と研究を読んで6つの止まり方に整理しているノートです。",
              inLanguage: "ja",
            }),
          }}
        />
      </main>
    </>
  );
}
