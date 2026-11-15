import { PropsWithChildren, useEffect } from 'react'
import { useDidShow } from '@tarojs/taro'
import { initCloud } from './utils/cloud'
import { enableAutoSync, syncSilentlyThrottled } from './utils/sync'

import './app.scss'

// 云开发初始化：失败不阻塞本地功能，登录/同步入口会给出具体指引
initCloud()

function App({ children }: PropsWithChildren) {
  // 开启数据变更自动同步：本地写入 → 3 秒去抖 → 后台静默同步
  useEffect(() => {
    enableAutoSync()
  }, [])

  // 启动与回前台时节流静默同步（60 秒窗口）：拉云端合并落盘后推回
  useDidShow(() => {
    void syncSilentlyThrottled()
  })

  // children 是将要会渲染的页面
  return children
}

export default App
