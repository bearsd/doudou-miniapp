// 通义万相图生图云函数
// 环境变量：DASHSCOPE_API_KEY（阿里云百炼 API Key）
const https = require('https')
const http = require('http')
const { URL } = require('url')

const STYLE_PROMPTS = {
  crisp:
    '将这张图片转换成精致清晰的像素艺术拼豆风格，干净色块，边缘整齐，色彩鲜明，适合 Perler bead / fuse bead 图纸，正方形构图，不要文字水印',
  anime:
    '将这张图片转换成日系动漫像素风格，干净平涂色块，轮廓清晰，色彩饱和，适合拼豆像素画，正方形构图，不要文字水印',
  chibi:
    '将这张图片转换成可爱Q版像素风格，大头小身，简化五官，色块干净，适合拼豆手工，正方形构图，不要文字水印',
  stardew:
    '将这张图片转换成星露谷物语游戏像素风格，柔和复古色调，清晰像素格，适合拼豆图纸，正方形构图，不要文字水印',
}

function postJson(urlStr, headers, body) {
  return new Promise((resolve, reject) => {
    const u = new URL(urlStr)
    const data = JSON.stringify(body)
    const lib = u.protocol === 'http:' ? http : https
    const req = lib.request(
      {
        protocol: u.protocol,
        hostname: u.hostname,
        port: u.port || (u.protocol === 'http:' ? 80 : 443),
        path: u.pathname + u.search,
        method: 'POST',
        headers: Object.assign(
          {
            'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(data),
          },
          headers
        ),
        timeout: 55000,
      },
      (res) => {
        const chunks = []
        res.on('data', (c) => chunks.push(c))
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8')
          let json = null
          try {
            json = JSON.parse(text)
          } catch (e) {
            return reject(new Error('万相返回非 JSON：' + text.slice(0, 200)))
          }
          if (res.statusCode >= 400) {
            const msg =
              (json && (json.message || json.code)) ||
              'HTTP ' + res.statusCode
            return reject(new Error(String(msg)))
          }
          resolve(json)
        })
      }
    )
    req.on('error', reject)
    req.on('timeout', () => {
      req.destroy()
      reject(new Error('万相请求超时'))
    })
    req.write(data)
    req.end()
  })
}

function extractImageUrl(result) {
  const choices = result && result.output && result.output.choices
  if (!choices || !choices.length) return ''
  const content = choices[0].message && choices[0].message.content
  if (!content) return ''
  if (typeof content === 'string') {
    const m = content.match(/https?:\/\/[^\s"'\\]+/)
    return m ? m[0] : ''
  }
  if (Array.isArray(content)) {
    for (let i = 0; i < content.length; i++) {
      const item = content[i]
      if (!item) continue
      if (item.image) return item.image
      if (item.type === 'image' && item.image) return item.image
      if (item.url) return item.url
    }
  }
  return ''
}

exports.main = async (event) => {
  const apiKey = process.env.DASHSCOPE_API_KEY || ''
  if (!apiKey) {
    return {
      ok: false,
      error: '未配置 DASHSCOPE_API_KEY，请在云函数环境变量中填写百炼 API Key',
    }
  }

  const imageUrl = event.imageUrl || event.image_url || ''
  const styleKey = event.styleKey || 'crisp'
  const customPrompt = event.prompt || ''
  if (!imageUrl) {
    return { ok: false, error: '缺少 imageUrl' }
  }

  const prompt =
    customPrompt ||
    STYLE_PROMPTS[styleKey] ||
    STYLE_PROMPTS.crisp

  try {
    const result = await postJson(
      'https://dashscope.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation',
      { Authorization: 'Bearer ' + apiKey },
      {
        model: 'wan2.6-image',
        input: {
          messages: [
            {
              role: 'user',
              content: [
                { text: prompt },
                { image: imageUrl },
              ],
            },
          ],
        },
        parameters: {
          enable_interleave: false,
          n: 1,
          watermark: false,
          size: '1024*1024',
        },
      }
    )

    const outUrl = extractImageUrl(result)
    if (!outUrl) {
      return {
        ok: false,
        error: '万相未返回图片，请检查模型权限或配额',
        raw: result,
      }
    }
    return {
      ok: true,
      imageUrl: outUrl,
      styleKey,
      requestId: result.request_id || '',
    }
  } catch (e) {
    return {
      ok: false,
      error: e.message || String(e),
    }
  }
}
