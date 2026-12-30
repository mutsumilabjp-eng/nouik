/* eslint-disable @next/next/no-html-link-for-pages, @next/next/no-img-element */
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { articleUrl, getArticleBySlug, getArticles, heroPhotoFor, markdownToNodes, memoBox, tocList } from "../../site";

type Params = {
  params: Promise<{ slug: string }>;
};

const baseUrl = "https://nouiki-lab.com";

export function generateStaticParams() {
  return getArticles().map((article) => ({ slug: article.slug }));
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const article = getArticleBySlug(slug);
  if (!article) return {};

  const canonical = articleUrl(article);
  const hero = heroPhotoFor(getArticles().findIndex((item) => item.f_id === article.f_id));
  return {
    title: article.title,
    description: article.meta_description,
    keywords: [article.target_keyword],
    alternates: {
      canonical,
    },
    openGraph: {
      title: article.title,
      description: article.meta_description,
      type: "article",
      url: canonical,
      siteName: "脳イキ研究ノート",
      images: [hero],
    },
    twitter: {
      card: "summary_large_image",
      title: article.title,
      description: article.meta_description,
      images: [hero],
    },
  };
}

export default async function ArticlePage({ params }: Params) {
  const { slug } = await params;
  const article = getArticleBySlug(slug);
  if (!article) notFound();

  const articles = getArticles();
  const idToUrl = Object.fromEntries(articles.map((item) => [item.f_id, articleUrl(item)]));
  const related = article.internal_links.filter((id) => id !== article.f_id && articles.some((item) => item.f_id === id)).slice(0, 3);
  const hero = heroPhotoFor(articles.findIndex((item) => item.f_id === article.f_id));
  const body = article.body.replace(/^# .*\n+/, "").trim();
  const canonicalPath = articleUrl(article);
  const canonicalUrl = `${baseUrl}${canonicalPath}`;

  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Article",
        "@id": `${canonicalUrl}#article`,
        headline: article.title,
        description: article.meta_description,
        url: canonicalUrl,
        mainEntityOfPage: canonicalUrl,
        dateModified: article.last_updated,
        inLanguage: "ja",
        author: {
          "@type": "Person",
          name: "汐（セイ）",
          url: `${baseUrl}/about`,
          description: "体験談と研究資料を分けて調査・編集する編集者。脳イキ経験者ではないことを開示しています。",
        },
        isPartOf: {
          "@type": "WebSite",
          name: "脳イキ研究ノート",
          url: baseUrl,
        },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "ホーム",
            item: baseUrl,
          },
          {
            "@type": "ListItem",
            position: 2,
            name: article.title,
            item: canonicalUrl,
          },
        ],
      },
    ],
  };

  return (
    <main className="article-shell">
      <nav className="breadcrumb" aria-label="パンくず">
        <a href="/">脳イキ研究ノート</a>
        <span>/</span>
        <span>{article.group}</span>
      </nav>

      <article className="article">
        <header className="article-head">
          <h1>{article.title}</h1>
          <p className="article-meta">
            編集・調査 <a href="/about">汐（セイ）</a>{"\u3000"}｜{"\u3000"}{article.last_updated} 更新
          </p>
        </header>
        <figure className="wide-photo">
          <img src={hero} alt="" width={1680} height={720} />
        </figure>
        {markdownToNodes(body, idToUrl, Number(article.f_id.slice(1)))}

        {article.f_id === "F09" ? null : (
          <aside className="article-note">
            <p>
              途中で頭が痛くなったり、動悸がしたりした日は、そこでやめる。
              <a href="/articles/f-09-safety">頭痛や動悸が出た時の目安</a>
            </p>
          </aside>
        )}
      </article>

      {/* F20はメモの中身（6つの止まり方）と話が合わないので、メモを作り直すまで枠を出さない */}
      {["F15", "F20"].includes(article.f_id) ? null : <section className="after-article">{memoBox("article")}</section>}

      {related.length ? (
        <section className="after-article">
          <h2>近い状態の記事</h2>
          {tocList(related)}
        </section>
      ) : null}

      <script
        type="application/ld+json"
        suppressHydrationWarning
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />
    </main>
  );
}
