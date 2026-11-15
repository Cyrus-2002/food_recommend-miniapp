import { PropsWithChildren } from 'react'
import { initCloud } from './utils/cloud'

import './app.scss'

// 云开发初始化：失败不阻塞本地功能，登录/同步入口会给出具体指引
initCloud()

function App({ children }: PropsWithChildren) {
  // children 是将要会渲染的页面
  return children
}

export default App
