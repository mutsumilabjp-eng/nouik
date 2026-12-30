/* eslint-disable @next/next/no-html-link-for-pages */
import type { ReactNode } from "react";
import { rawArticles } from "./content-data";
import { seoArticleOverrides } from "./seo-overrides";
import { rewrites202612 } from "./rewrites-2026-12";
import SubscriptionForm from "./subscription-form";

export type Article = {
  f_id: string;
  title: string;
  meta_description: string;
  target_keyword: string;
  category: string;
  tier: string;
  internal_links: string[];
  version: string;
  last_updated: string;
  body: string;
  file: string;
  slug: string;
  group: string;
};

export const categoryOrder = ["はじめに", "うまくいかない時", "状態別", "安全性"] as const;
export const premiumGuideUrl = "https://note.com/sei_nouiki";

const categoryMap: Record<string, (typeof categoryOrder)[number]> = {
  F15: "はじめに",
  F01: "はじめに",
  F16: "はじめに",
  F14: "はじめに",
  F17: "はじめに",
  F18: "はじめに",
  F19: "はじめに",
  F02: "はじめに",
  F04: "はじめに",
  F13: "うまくいかない時",
  F05: "うまくいかない時",
  F06: "うまくいかない時",
  F07: "うまくいかない時",
  F08: "うまくいかない時",
  F11: "うまくいかない時",
  F12: "うまくいかない時",
  F20: "うまくいかない時",
  F10: "状態別",
  F09: "安全性",
};



function parseFrontMatter(raw: string, file: string) {
  const match = raw.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!match) throw new Error(`Missing front matter: ${file}`);
  const meta: Record<string, string | string[]> = {};
  for (const line of match[1].split("\n")) {
    const [key, ...rest] = line.split(":");
    const rawValue = rest.join(":").trim();
    if (!key || rawValue === "") continue;
    meta[key.trim()] = rawValue.startsWith("[") ? JSON.parse(rawValue) : rawValue.replace(/^"|"$/g, "");
  }
  return { meta, body: match[2].trim() };
}

function slugFor(file: string) {
  const id = file.slice(0, 3).toLowerCase().replace("f", "f-");
  return `${id}-${file.replace(/^F\d+_/, "").replace(/\.md$/, "").replaceAll("_", "-")}`;
}

export function getArticles(): Article[] {
  return rawArticles.map(([file, raw]) => {
    const { meta, body } = parseFrontMatter(raw, file);
    const f_id = String(meta.f_id);
    const override = { ...(seoArticleOverrides[f_id] ?? {}), ...(rewrites202612[f_id] ?? {}) };
    return {
      f_id,
      title: override.title ?? String(meta.title),
      meta_description: override.meta_description ?? String(meta.meta_description),
      target_keyword: override.target_keyword ?? String(meta.target_keyword),
      category: String(meta.category),
      tier: String(meta.tier),
      internal_links: override.internal_links ?? (meta.internal_links as string[]),
      version: String(meta.version),
      last_updated: override.last_updated ?? String(meta.last_updated),
      body: override.body ?? body,
      file,
      slug: slugFor(file),
      group: categoryMap[f_id] ?? "はじめに",
    };
  });
}

export function getArticleById(id: string) {
  return getArticles().find((article) => article.f_id === id);
}

export function getArticleBySlug(slug: string) {
  return getArticles().find((article) => article.slug === slug);
}

export function getArticlesByGroup() {
  const articles = getArticles();
  return Object.fromEntries(categoryOrder.map((group) => [group, articles.filter((article) => article.group === group)])) as Record<
    (typeof categoryOrder)[number],
    Article[]
  >;
}

export function articleUrl(article: Article) {
  return `/articles/${article.slug}`;
}

export const typeDescriptions: Record<string, [string, string]> = {
  F05: ["何も感じない", "最後まで聞いても変化がないまま終わる。自分の感覚が鈍いのかと気になり始める。"],
  F11: ["反応はあるのに、気持ちよくない", "ぞわぞわしたり耳がむずがゆくなったりするのに、心地よさにはつながらない。"],
  F08: ["いい所で冷める", "少し近づいた気がした瞬間、ふっと現実に引き戻される。毎回あと一歩で切れる。"],
  F06: ["明日の予定が浮かぶ", "目を閉じているのに、仕事や家の用事が次々に出てきて頭が静かにならない。"],
  F07: ["怖くなって力が入る", "体が反応しかけると、知らない感覚への戸惑いで肩に力が入る。"],
  F12: ["一度だけで、戻らない", "前に一度だけ強い感覚があった。同じ音声を聞き直しても、あの時に戻れない。"],
  F15: ["脳イキのやり方", "音声とイメージ、二つの入り口。始める前に整えておくことと、やめた方がいいサイン。"],
  F01: ["脳イキとは何か", "体に触れず、音声などで起きると語られる感覚。言葉の使われ方から整理します。"],
  F16: ["脳イキはどんな感覚か", "ぞわぞわ、温かさ、力が抜ける。語られる感覚の幅と、ASMRとの重なりと違い。"],
  F14: ["ASMR・催眠音声との違い", "聞いているのは音か、言葉か。注意の向く先で分けると、止まり方の違いも見えてくる。"],
  F17: ["脳イキ音声の聞き方", "イヤホンかスピーカーか、音量、時間帯、長さ。作品を替える前に、聞く条件が注意と体に何をするかを見ます。"],
  F18: ["脳イキのコツと練習", "力を抜く、集中する、期待しない。やろうとすると逆に働く理由と、続け方のやめどきを見ます。"],
  F19: ["エナジーオーガズムとの違い", "届く音から始まるか、自分の呼吸から始まるか。つまずく場所と、呼吸の側で気をつけたい体の合図を分けます。"],
  F20: ["「イケ」で冷めた時の、声の選び方", "知らない男の声に命令されて、濡れかけていたのに乾いた。合わない声は、最初の一言で切る。"],
  F02: ["脳イキは本当にあるのか", "体験談で語られる話と、ASMRの研究で観察されている変化の境目をたどります。"],
  F04: ["嘘っぽく見える話の読み方", "誇張された表現や極端な体験談に違和感を覚える理由を、読み手の側からほどきます。"],
  F13: ["「できない」を6つに分ける", "何も感じない、冷める、怖い。ひとまとめにせず、どこで止まったかから見直します。"],
  F10: ["6つの止まり方の一覧", "それぞれの状態を短く並べました。自分に近いものが分からない時に。"],
  F09: ["やめどきと、相談の目安", "頭痛や動悸、眠れない状態が続く時に。続けずに止める目安をまとめています。"],
};

export const typeOrder = ["F05", "F11", "F08", "F06", "F07", "F12"];

export function tocList(ids: string[]): ReactNode {
  const articles = getArticles();
  return (
    <ol className="toc">
      {ids.map((id) => {
        const article = articles.find((item) => item.f_id === id);
        if (!article) return null;
        const [label, description] = typeDescriptions[id] ?? [article.title, article.meta_description];
        return (
          <li key={id}>
            <a href={articleUrl(article)}>
              <span className="t">{label}</span>
              <span className="d">{description}</span>
            </a>
          </li>
        );
      })}
    </ol>
  );
}

export function memoBox(source: "top" | "article" | "note" | "guide" = "top") {
  return (
    <div className="memo" id="memo">
      <h2>昨日の状態を、1分で分けるメモ</h2>
      <p>6つの止まり方から、昨日の自分に近いものを選ぶだけの1枚です。メールで届きます。費用はかからず、いつでも解除できます。</p>
      <SubscriptionForm
        cta={source === "top" ? "top-free-memo" : source === "note" ? "note-free-memo" : source === "guide" ? "guide-free-memo" : "article-free-memo"}
        description="昨日どこで止まったのかを分けるための短いメモです。"
        heading="昨日の状態を1分で分けるメモ"
        kind="content"
        submitLabel="メモを受け取る"
      />
      <p className="fine">
        登録の前に<a href="/privacy">個人情報の扱い</a>をご確認ください。
      </p>
    </div>
  );
}

function inlineNodes(text: string, idToUrl: Record<string, string>): ReactNode[] {
  const parts: ReactNode[] = [];
  const regex = /\[([^\]]+)\]\((F\d+|GUIDE|MEMO)\)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text))) {
    if (match.index > lastIndex) parts.push(text.slice(lastIndex, match.index));
    parts.push(
      <a href={match[2] === "GUIDE" ? "/premium-guide" : match[2] === "MEMO" ? "#memo" : idToUrl[match[2]] || "#"} key={`${match[2]}-${match.index}`}>
        {match[1]}
      </a>,
    );
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) parts.push(text.slice(lastIndex));
  return parts;
}

// 記事のトップ写真。公開順（rawArticles の並び）で1枚ずつ進め、24枚で一巡する。
// 同じ写真は最低10記事あける決まり：この配列は常に11枚以上を保つこと（今は24枚なので23記事あく）。
const heroPhotos = Array.from({ length: 24 }, (_, i) => `/images/hero/hero-${String(i + 1).padStart(2, "0")}.jpg`);

export function heroPhotoFor(articleIndex: number) {
  return heroPhotos[articleIndex % heroPhotos.length];
}

// 記事の途中に挟む、ひと息つくための写真（意味は持たせない。Pexels、PHOTOS.md 参照）
const breathPhotos = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `/images/breath/breath-0${n}.jpg`);

function breathFigure(key: string, index: number) {
  return (
    <figure className="breath" key={key} aria-hidden="true">
      <img src={breathPhotos[index % breathPhotos.length]} alt="" width={1440} height={600} loading="lazy" decoding="async" />
    </figure>
  );
}

/** breathSeed を渡すと、3つ目と5つ目の見出しの前に写真を1枚ずつ挟む（記事ごとに違う写真になる）。 */
export function markdownToNodes(markdown: string, idToUrl: Record<string, string>, breathSeed?: number) {
  const blocks: ReactNode[] = [];
  let listItems: string[] = [];
  let h2Count = 0;

  function flushList() {
    if (!listItems.length) return;
    const items = listItems;
    listItems = [];
    blocks.push(
      <ul key={`ul-${blocks.length}`}>
        {items.map((item, index) => (
          <li key={index}>{inlineNodes(item, idToUrl)}</li>
        ))}
      </ul>,
    );
  }

  for (const line of markdown.split("\n")) {
    if (line.startsWith("## ")) {
      flushList();
      h2Count += 1;
      if (breathSeed !== undefined && (h2Count === 3 || h2Count === 5)) {
        blocks.push(breathFigure(`breath-${blocks.length}`, breathSeed + (h2Count === 5 ? 4 : 0)));
      }
      blocks.push(<h2 key={`h2-${blocks.length}`}>{inlineNodes(line.slice(3), idToUrl)}</h2>);
    } else if (line.startsWith("### ")) {
      flushList();
      blocks.push(<h3 key={`h3-${blocks.length}`}>{inlineNodes(line.slice(4), idToUrl)}</h3>);
    } else if (line.startsWith("- ")) {
      listItems.push(line.slice(2));
    } else if (line.trim() === "") {
      flushList();
    } else {
      flushList();
      blocks.push(<p key={`p-${blocks.length}`}>{inlineNodes(line, idToUrl)}</p>);
    }
  }

  flushList();
  return blocks;
}
