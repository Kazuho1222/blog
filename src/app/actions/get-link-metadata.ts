'use server'

import { type DefaultTreeAdapterTypes, parse } from 'parse5'
import type { LinkMetadata } from '@/src/types/link-metadata'

const YOUTUBE_API_ENDPOINT = 'https://www.googleapis.com/youtube/v3/videos'

/**
 * YouTubeの動画IDを抽出する
 */
function extractYouTubeId(url: string): string | null {
  const regExp =
    /^.*((youtu.be\/)|(v\/)|(\/u\/\w\/)|(embed\/)|(watch\?))\??v?=?([^#&?]*).*/
  const match = url.match(regExp)
  return match && match[7].length === 11 ? match[7] : null
}

/**
 * YouTube Data API を使用してメタデータを取得
 */
async function getYouTubeMetadata(
  videoId: string,
  url: string,
): Promise<LinkMetadata | null> {
  const apiKey = process.env.YOUTUBE_API_KEY
  if (!apiKey) return null

  // YouTube IDの形式を厳密にチェック (11文字の英数字、ハイフン、アンダースコアのみ)
  if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
    return null
  }

  try {
    // URLオブジェクトを使用して安全に構築し、SSRFのリスクを排除
    const apiUrl = new URL(YOUTUBE_API_ENDPOINT)
    apiUrl.searchParams.set('part', 'snippet')
    apiUrl.searchParams.set('id', videoId)
    apiUrl.searchParams.set('key', apiKey)

    const res = await fetch(apiUrl, {
      next: { revalidate: 3600 * 24 }, // 24時間キャッシュ
    })
    const data = await res.json()

    if (!data.items || data.items.length === 0) return null

    const snippet = data.items[0].snippet
    return {
      url,
      title: snippet.title,
      description: snippet.description.substring(0, 160),
      image:
        snippet.thumbnails.maxres?.url ||
        snippet.thumbnails.high?.url ||
        snippet.thumbnails.default?.url,
      favicon: 'https://www.youtube.com/favicon.ico',
    }
  } catch (error) {
    console.error('YouTube API error:', error)
    return null
  }
}

/**
 * 指定されたURLからOGPメタデータを取得するServer Action
 */
export async function getLinkMetadata(url: string): Promise<LinkMetadata> {
  // 1. YouTubeかどうかを判定
  const videoId = extractYouTubeId(url)
  if (videoId) {
    const ytMetadata = await getYouTubeMetadata(videoId, url)
    if (ytMetadata) return ytMetadata
  }

  // 2. YouTube以外、またはAPIが失敗した場合は従来のスクレイピング
  try {
    const res = await fetch(url, {
      headers: {
        'user-agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      },
    })

    if (!res.ok) {
      console.error('OGP fetch error for URL:', url, res.status)
      return { url }
    }

    const html = await res.text()
    const baseUrl = res.url || url
    const meta = extractOgMeta(html)

    return {
      url,
      title: meta.ogTitle || meta.twitterTitle || url,
      description: meta.ogDescription || meta.twitterDescription || '',
      image: meta.ogImage ? resolveUrl(meta.ogImage, baseUrl) : undefined,
      favicon: meta.favicon ? resolveUrl(meta.favicon, baseUrl) : undefined,
    }
  } catch (error) {
    console.error('Failed to fetch link metadata for URL:', url, error)
    return { url }
  }
}

interface OgMeta {
  ogTitle?: string
  ogDescription?: string
  ogImage?: string
  twitterTitle?: string
  twitterDescription?: string
  favicon?: string
}

function resolveUrl(value: string, baseUrl: string): string {
  try {
    return new URL(value, baseUrl).href
  } catch {
    return value
  }
}

function getAttr(
  node: DefaultTreeAdapterTypes.Element,
  name: string,
): string | undefined {
  return node.attrs.find((attr) => attr.name === name)?.value
}

/**
 * HTMLのhead内からOGP/Twitterメタタグとfaviconを抽出する
 */
function extractOgMeta(html: string): OgMeta {
  const document = parse(html)
  const meta: OgMeta = {}

  const visit = (node: DefaultTreeAdapterTypes.ChildNode): void => {
    if (!('tagName' in node)) return

    if (node.tagName === 'meta') {
      const key = getAttr(node, 'property') || getAttr(node, 'name')
      const content = getAttr(node, 'content')
      if (key && content) {
        switch (key) {
          case 'og:title':
            meta.ogTitle ??= content
            break
          case 'og:description':
            meta.ogDescription ??= content
            break
          case 'og:image':
            meta.ogImage ??= content
            break
          case 'twitter:title':
            meta.twitterTitle ??= content
            break
          case 'twitter:description':
            meta.twitterDescription ??= content
            break
        }
      }
    } else if (node.tagName === 'link') {
      const rel = getAttr(node, 'rel')?.toLowerCase()
      const href = getAttr(node, 'href')
      if (
        href &&
        rel &&
        (rel === 'icon' ||
          rel === 'shortcut icon' ||
          rel === 'apple-touch-icon')
      ) {
        meta.favicon ??= href
      }
    }

    // head配下のみ走査すれば十分だが、head外に置かれたmetaにも備えて全体を辿る
    for (const child of node.childNodes) {
      visit(child)
    }
  }

  for (const child of document.childNodes) {
    visit(child)
  }

  return meta
}
