import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getLinkMetadata } from '@/src/app/actions/get-link-metadata'

function htmlResponse(html: string, url = 'https://example.com/'): Response {
  return {
    ok: true,
    status: 200,
    url,
    text: async () => html,
  } as Response
}

const OG_HTML = `<!doctype html>
<html>
  <head>
    <meta property="og:title" content="テストページ" />
    <meta property="og:description" content="これはテストページです" />
    <meta property="og:image" content="https://example.com/image.jpg" />
    <link rel="icon" href="https://example.com/favicon.ico" />
  </head>
  <body></body>
</html>`

describe('getLinkMetadata サーバーアクション', () => {
  const originalEnv = process.env

  beforeEach(() => {
    vi.resetModules()
    process.env = { ...originalEnv }
    global.fetch = vi.fn()
  })

  afterEach(() => {
    process.env = originalEnv
    vi.restoreAllMocks()
  })

  describe('一般的なURL (OGPスクレイピング)', () => {
    it('有効なURLに対してメタデータを取得できること', async () => {
      vi.mocked(global.fetch).mockResolvedValue(htmlResponse(OG_HTML))

      const url = 'https://example.com'
      const result = await getLinkMetadata(url)

      expect(result).toEqual({
        url,
        title: 'テストページ',
        description: 'これはテストページです',
        image: 'https://example.com/image.jpg',
        favicon: 'https://example.com/favicon.ico',
      })
    })

    it('ogTitleがない場合はTwitterのタイトルを使用すること', async () => {
      const html = `<!doctype html>
<html>
  <head>
    <meta name="twitter:title" content="Twitterページ" />
    <meta property="og:description" content="これはテストページです" />
  </head>
  <body></body>
</html>`
      vi.mocked(global.fetch).mockResolvedValue(htmlResponse(html))

      const url = 'https://example.com'
      const result = await getLinkMetadata(url)

      expect(result?.title).toBe('Twitterページ')
    })

    it('相対URLのog:imageとfaviconを絶対URLに解決すること', async () => {
      const html = `<!doctype html>
<html>
  <head>
    <meta property="og:title" content="テストページ" />
    <meta property="og:image" content="/image.jpg" />
    <link rel="shortcut icon" href="/favicon.ico" />
  </head>
  <body></body>
</html>`
      vi.mocked(global.fetch).mockResolvedValue(htmlResponse(html))

      const result = await getLinkMetadata('https://example.com/page')

      expect(result.image).toBe('https://example.com/image.jpg')
      expect(result.favicon).toBe('https://example.com/favicon.ico')
    })

    it('取得が失敗した場合は適切にエラーハンドリングされること', async () => {
      vi.mocked(global.fetch).mockResolvedValue({
        ok: false,
        status: 500,
        url: 'https://example.com/',
        text: async () => '',
      } as Response)

      const url = 'https://example.com'
      const result = await getLinkMetadata(url)

      expect(result).toEqual({ url })
    })
  })

  describe('YouTube URL', () => {
    const youtubeUrl = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
    const ogHtml = `<!doctype html>
<html>
  <head>
    <meta property="og:title" content="YouTube OGS Title" />
  </head>
  <body></body>
</html>`

    it('APIキーがある場合はYouTube APIからメタデータを取得すること', async () => {
      process.env.YOUTUBE_API_KEY = 'test-api-key'

      const mockApiResponse = {
        items: [
          {
            snippet: {
              title: 'Rick Astley - Never Gonna Give You Up',
              description: 'The official video for...',
              thumbnails: {
                maxres: {
                  url: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg',
                },
              },
            },
          },
        ],
      }

      vi.mocked(global.fetch).mockResolvedValue({
        ok: true,
        json: async () => mockApiResponse,
      } as Response)

      // 異なるYouTube URL形式でテスト
      const urls = [
        'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        'https://youtu.be/dQw4w9WgXcQ',
        'https://www.youtube.com/embed/dQw4w9WgXcQ',
      ]

      for (const url of urls) {
        const result = await getLinkMetadata(url)
        expect(result.title).toBe('Rick Astley - Never Gonna Give You Up')
      }

      expect(global.fetch).toHaveBeenCalledTimes(urls.length)
    })

    it('YouTube APIキーがない場合はスクレイピングにフォールバックすること', async () => {
      delete process.env.YOUTUBE_API_KEY

      vi.mocked(global.fetch).mockResolvedValue(
        htmlResponse(ogHtml, youtubeUrl),
      )

      const result = await getLinkMetadata(youtubeUrl)

      expect(global.fetch).toHaveBeenCalledTimes(1)
      expect(global.fetch).toHaveBeenCalledWith(youtubeUrl, expect.anything())
      expect(result.title).toBe('YouTube OGS Title')
    })

    it('YouTube APIがアイテムを返さない場合はスクレイピングにフォールバックすること', async () => {
      process.env.YOUTUBE_API_KEY = 'test-api-key'

      vi.mocked(global.fetch).mockImplementation(async (input) => {
        if (String(input).includes('googleapis.com')) {
          return {
            ok: true,
            json: async () => ({ items: [] }),
          } as Response
        }
        return htmlResponse(ogHtml, youtubeUrl)
      })

      const result = await getLinkMetadata(youtubeUrl)

      expect(result.title).toBe('YouTube OGS Title')
    })

    it('YouTube APIの取得に失敗した場合はスクレイピングにフォールバックすること', async () => {
      process.env.YOUTUBE_API_KEY = 'test-api-key'

      vi.mocked(global.fetch).mockImplementation(async (input) => {
        if (String(input).includes('googleapis.com')) {
          throw new Error('API Error')
        }
        return htmlResponse(ogHtml, youtubeUrl)
      })

      const result = await getLinkMetadata(youtubeUrl)

      expect(result.title).toBe('YouTube OGS Title')
    })
  })
})
