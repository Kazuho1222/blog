import { getPlaiceholder } from 'plaiceholder'
import Container from '../components/container'
import Hero from '../components/hero'
import Meta from '../components/meta'
import Pagination from '../components/pagination'
import Posts from '../components/posts'
import { getAllPosts } from '../lib/api'
import { eyecatchLocal } from '../lib/constants'
import { getImageBuffer } from '../lib/get-image-buffer'

export default async function Home() {
  const posts = await getAllPosts(4)

  if (!posts) {
    return <div>投稿がありません。</div>
  }

  for (const post of posts) {
    if (!post.eyecatch) {
      post.eyecatch = { ...eyecatchLocal }
    }
    try {
      const imageBuffer = await getImageBuffer(post.eyecatch.url)
      const { base64 } = await getPlaiceholder(imageBuffer)
      post.eyecatch.blurDataURL = base64
    } catch (error: unknown) {
      console.error('Error processing eyecatch for post:', post.slug, error)
      post.eyecatch.blurDataURL = '' // 画像処理に失敗した場合の代替値
    }
  }

  return (
    <main>
      <Container large={false}>
        <Meta pageTitle={''} pageDesc={''} />
        <Hero title="CUBE" subtitle="アウトプットしていくサイト" imageOn />

        <Posts posts={posts} />
        <Pagination nextUrl="/blog" nextText="More Posts" />
      </Container>
    </main>
  )
}
