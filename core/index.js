// core/index.js —— 统一导出
module.exports = Object.assign(
  {},
  require('./level.js'),
  require('./board.js'),
  require('./pixelize.js'),
  require('./pixelDirect.js'),
  require('./repair.js')
)
