const cloud = require('wx-server-sdk')
const https = require('https')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const APPID = process.env.WX_APPID || ''
const SECRET = process.env.WX_APPSECRET || ''
// release=正式版 / trial=体验版 / develop=开发版
const ENV_VERSION = process.env.WXACODE_ENV_VERSION || 'trial'

function getJson (url) {
  return new Promise((resolve, reject) => {
    https.get(url, (res) => {
      let data = ''
      res.on('data', (c) => { data += c })
      res.on('end', () => {
        try { resolve(JSON.parse(data)) } catch (e) { reject(new Error('接口返回异常')) }
      })
    }).on('error', reject)
  })
}

function postImage (url, body) {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify(body)
    const req = https.request(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(payload)
      }
    }, (res) => {
      const chunks = []
      res.on('data', (c) => chunks.push(c))
      res.on('end', () => {
        const buf = Buffer.concat(chunks)
        // 微信错误返回 JSON，成功返回图片二进制
        if (buf.length > 0 && buf[0] === 0x7b) {
          try {
            const err = JSON.parse(buf.toString())
            resolve({ err })
          } catch (e) {
            resolve({ err: { errmsg: buf.toString().slice(0, 120) } })
          }
        } else {
          resolve({ image: buf.toString('base64') })
        }
      })
    })
    req.on('error', reject)
    req.write(payload)
    req.end()
  })
}

exports.main = async () => {
  if (!APPID || !SECRET) {
    return { ok: false, error: '小程序码服务未配置（缺少 AppID/AppSecret）' }
  }
  try {
    const tokenRes = await getJson(
      'https://api.weixin.qq.com/cgi-bin/token?grant_type=client_credential&appid=' + APPID + '&secret=' + SECRET
    )
    if (!tokenRes.access_token) {
      return { ok: false, error: '获取凭证失败：' + (tokenRes.errmsg || '未知错误') }
    }
    const codeRes = await postImage(
      'https://api.weixin.qq.com/wxa/getwxacodeunlimit?access_token=' + tokenRes.access_token,
      {
        scene: 'share',
        page: 'pages/pets/index',
        env_version: ENV_VERSION,
        check_path: false,
        width: 430
      }
    )
    if (codeRes.err) {
      return { ok: false, error: '生成小程序码失败：' + (codeRes.err.errmsg || '未知错误') }
    }
    return { ok: true, data: { base64: codeRes.image, mime: 'image/png' } }
  } catch (e) {
    return { ok: false, error: e.message || '生成失败' }
  }
}
