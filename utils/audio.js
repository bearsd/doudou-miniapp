// utils/audio.js —— 音效池
//
// 用 wx.createInnerAudioContext 预分配几个音频实例做池（避免连击时同一个 ctx
// 还在播导致丢音）。三个音效放在 /audio/ 目录：
//   audio/pop.mp3       —— 每次填/搬一颗豆
//   audio/complete.mp3  —— 关卡完成
//   audio/error.mp3     —— 操作错误
//
// 缺文件时安静 no-op，不影响功能。

const POOL_SIZE = 4

const SOURCES = {
  pop: '/audio/pop.mp3',
  complete: '/audio/complete.mp3',
  error: '/audio/error.mp3',
}

// { key: [ctx, ctx, ctx, ctx] }
const pool = {}
const cursor = {}
let ready = false

function initAudio() {
  if (ready) return
  for (const key of Object.keys(SOURCES)) {
    pool[key] = []
    cursor[key] = 0
    for (let i = 0; i < POOL_SIZE; i++) {
      const ctx = wx.createInnerAudioContext({ useWebAudioImplement: true })
      ctx.src = SOURCES[key]
      ctx.volume = 1
      // 打不开的文件不抛错，只 warn 一次
      ctx.onError((err) => {
        // 忽略：音效文件缺失是允许的
      })
      pool[key].push(ctx)
    }
  }
  ready = true
}

function play(key) {
  if (!ready) initAudio()
  const bank = pool[key]
  if (!bank || bank.length === 0) return
  const idx = cursor[key]
  cursor[key] = (idx + 1) % bank.length
  const ctx = bank[idx]
  try {
    ctx.stop()
    ctx.seek(0)
    ctx.play()
  } catch (e) {}
}

module.exports = {
  initAudio,
  play,
}
