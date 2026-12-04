'use client'

import { useUser } from '@clerk/nextjs'
import Link from 'next/link'
import BlogDeleteButton from '@/src/components/blog-delete-button'
import { Button } from '@/src/components/ui/button'

/**
 * 記事ページの管理者用操作（編集・削除）。
 * サーバー側で Clerk の auth() を呼ぶと記事ページ全体が動的レンダリングになり
 * 静的生成できなくなるため、管理者判定はクライアント側で行う。
 * （判定に使うメールアドレスは NEXT_PUBLIC_ のため元々クライアント公開情報）
 */
export default function PostAdminControls({
  blogId,
  slug,
}: {
  blogId: string
  slug: string
}) {
  const { isLoaded, user } = useUser()

  if (!isLoaded || !user) {
    return null
  }

  const allowedEmail =
    process.env.NEXT_PUBLIC_ALLOWED_ADMIN_EMAIL?.toLowerCase()

  if (!allowedEmail) {
    return null
  }

  // サーバー側 checkAdmin の emailAddresses[0] 前提に合わせ、プライマリだけでなく全アドレスと照合する
  const emails = user.emailAddresses.map((e) =>
    e.emailAddress.toLowerCase(),
  )

  if (!emails.includes(allowedEmail)) {
    return null
  }

  return (
    <div className="flex justify-end space-x-4">
      <Link href={`/edit-blog/${slug}`}>
        <Button variant="secondary">Edit</Button>
      </Link>
      <BlogDeleteButton blogId={blogId} />
    </div>
  )
}
