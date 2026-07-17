// utils/config.js —— 环境配置（接万相前请填写）
//
// 1. 微信开发者工具开通「云开发」，创建环境后把环境 ID 填到 cloudEnvId
// 2. 上传并部署 cloudfunctions/wanxiangStyle
// 3. 在云函数配置里设置环境变量 DASHSCOPE_API_KEY = 你的百炼 API Key

module.exports = {
  // 例如：'cloud1-xxxxx'；留空则不初始化云开发，AI 风格会回退本地
  cloudEnvId: '',

  // 是否默认开启 AI（风格本身 useAi=true 时生效）
  aiDefaultOn: false,

  // 云函数名
  wanxiangFunction: 'wanxiangStyle',

  // 云存储目录
  aiUploadDir: 'ai-input',
}
