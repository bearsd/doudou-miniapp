// utils/wanxiang.js —— 小程序侧调用万相云函数
const config = require('./config.js')

function isCloudReady() {
  return !!(config.cloudEnvId && wx.cloud)
}

function ensureCloud() {
  if (!config.cloudEnvId) {
    throw new Error('未填写 cloudEnvId，请先在 utils/config.js 配置云环境 ID')
  }
  if (!wx.cloud) {
    throw new Error('当前基础库不支持云开发，请提升基础库版本')
  }
}

function uploadLocalImage(tempFilePath) {
  ensureCloud()
  const ext = (tempFilePath.match(/\.[a-zA-Z0-9]+$/) || ['.jpg'])[0]
  const cloudPath =
    config.aiUploadDir + '/' + Date.now() + '-' + Math.floor(Math.random() * 1e6) + ext
  return wx.cloud
    .uploadFile({
      cloudPath,
      filePath: tempFilePath,
    })
    .then((res) => {
      if (!res.fileID) throw new Error('上传云存储失败')
      return wx.cloud.getTempFileURL({ fileList: [res.fileID] })
    })
    .then((res) => {
      const item = res.fileList && res.fileList[0]
      if (!item || !item.tempFileURL) throw new Error('获取临时链接失败')
      return {
        fileID: item.fileID,
        tempFileURL: item.tempFileURL,
      }
    })
}

function stylizeImage(options) {
  ensureCloud()
  const opts = options || {}
  return wx.cloud
    .callFunction({
      name: config.wanxiangFunction,
      data: {
        imageUrl: opts.imageUrl,
        styleKey: opts.styleKey || 'crisp',
        prompt: opts.prompt || '',
      },
    })
    .then((res) => {
      const result = (res && res.result) || {}
      if (!result.ok) {
        throw new Error(result.error || '万相生成失败')
      }
      return result
    })
}

// 完整流程：本地图 → 云存储 → 万相 → AI 图 URL
function runWanxiangPipeline(tempFilePath, styleKey) {
  return uploadLocalImage(tempFilePath).then((up) =>
    stylizeImage({
      imageUrl: up.tempFileURL,
      styleKey: styleKey,
    }).then((ai) => ({
      sourceFileID: up.fileID,
      aiImageUrl: ai.imageUrl,
      requestId: ai.requestId || '',
    }))
  )
}

module.exports = {
  isCloudReady,
  uploadLocalImage,
  stylizeImage,
  runWanxiangPipeline,
}
