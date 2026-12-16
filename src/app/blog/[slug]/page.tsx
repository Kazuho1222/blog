import Image from 'next/image'
import { notFound } from 'next/navigation'
import { getPlaiceholder } from 'plaiceholder'
import Container from '@/src/components/container'
import ConvertBody from '@/src/components/convert-body'
import Pagination from '@/src/components/pagination'
import PostAdminControls from '@/src/components/post-admin-controls'
import PostBody from '@/src/components/post-body'
import PostCategories from '@/src/components/post-categories'
import PostHeader from '@/src/components/post-header'
import {
  TwoColumn,
  TwoColumnMain,
  TwoColumnSidebar,
} from '@/src/components/two-column'
import { getAdjacentPosts, getAllSlugs, getPostBySlug } from '@/src/lib/api'
import { openGraphMetadata, twitterMetadata } from '@/src/lib/base-metadata'
import { eyecatchLocal, siteMeta } from '@/src/lib/constants'
import extractText from '@/src/lib/extract-text'
import { getImageBuffer } from '@/src/lib/get-image-buffer'

const { siteTitle, siteUrl } = siteMeta

export default async function Post(props: {
  params: Promise<{ slug: string }>
}) {
  const params = await props.params
  const slug = params.slug

  const post = await getPostBySlug(slug)

  if (!post) {
    notFound()
  }

  const adjacentPosts = await getAdjacentPosts(post.publishDate)

  const { id, title, publishDate: publish, _content, categories } = post
  const eyecatch = post.eyecatch ?? eyecatchLocal

  if (!post.eyecatch) {
    post.eyecatch = { ...eyecatchLocal }
  }
  // 画像処理も1回にまとめる
  try {
    const imageBuffer = await getImageBuffer(eyecatch.url)
    const { base64 } = await getPlaiceholder(imageBuffer)
    post.eyecatch.blurDataURL = base64
  } catch (error: unknown) {
    console.error('Error processing eyecatch for post:', slug, error)
    post.eyecatch.blurDataURL = '' // 画像処理に失敗した場合の代替値
  }

  // getAdjacentPostsは { prev, next } を返すためそのまま分割代入
  const { prev: prevPost, next: nextPost } = adjacentPosts

  return (
    <Container large={false}>
      <article>
        <div className="flex items-center justify-between">
          <PostHeader title={title} subtitle="Blog Article" publish={publish} />
          <PostAdminControls blogId={id} slug={slug} />
        </div>

        <figure>
          <Image
            key={eyecatch.url}
            src={eyecatch.url}
            alt={title}
            // layout="responsive"
            width={eyecatch.width}
            height={eyecatch.height}
            sizes="(min-width:1152px)1152px,100vw"
            priority
            placeholder={post.eyecatch.blurDataURL ? 'blur' : 'empty'}
            blurDataURL={post.eyecatch.blurDataURL}
          />
        </figure>

        <TwoColumn>
          <TwoColumnMain>
            <PostBody>
              <ConvertBody contentHTML={_content} />
            </PostBody>
          </TwoColumnMain>
          <TwoColumnSidebar>
            <PostCategories categories={categories} />
          </TwoColumnSidebar>
        </TwoColumn>
        <Pagination
          prevText={prevPost?.title ?? ''}
          prevUrl={prevPost ? `/blog/${prevPost.slug}` : '#'}
          nextText={nextPost?.title ?? ''}
          nextUrl={nextPost ? `/blog/${nextPost.slug}` : '#'}
        />
      </article>
    </Container>
  )
}

export async function generateStaticParams() {
  const allSlugs = await getAllSlugs()

  if (!allSlugs || allSlugs.length === 0) {
    return []
  }
  return allSlugs.map(({ slug }: { slug: string }) => {
    return { slug: slug }
  })
}

// メタデータ
export async function generateMetadata(props: {
  params: Promise<{ slug: string }>
}) {
  const params = await props.params
  const slug = params.slug
  const post = await getPostBySlug(slug)

  // データがない場合は最低限のメタデータを返す（notFoundはPageコンポーネントに任せる）
  if (!post) {
    return { title: 'Not Found' }
  }

  const { title: pageTitle, _content } = post
  const pageDesc = extractText(_content)
  const eyecatch = post.eyecatch ?? eyecatchLocal

  const ogpTitle = `${pageTitle} | ${siteTitle}`
  const ogpUrl = new URL(`/blog/${slug}`, siteUrl).toString()

  return {
    title: pageTitle,
    description: pageDesc,
    openGraph: {
      ...openGraphMetadata,
      title: ogpTitle,
      description: pageDesc,
      url: ogpUrl,
      images: [
        {
          url: eyecatch.url,
          width: eyecatch.width,
          height: eyecatch.height,
        },
      ],
    },
    twitter: {
      ...twitterMetadata,
      title: ogpTitle,
      description: pageDesc,
      images: [eyecatch.url],
    },
  }
}
