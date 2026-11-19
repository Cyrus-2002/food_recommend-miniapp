import { PropsWithChildren, useEffect } from 'react'
import { useDidShow } from '@tarojs/taro'
import { initCloud } from './utils/cloud'
import { enableAutoSync, syncSilentlyThrottled } from './utils/sync'
import { clearSelectedIngredients } from './utils/storage'

import './app.scss'

// 云开发初始化：失败不阻塞本地功能，登录/同步入口会给出具体指引
initCloud()

// 冷启动（含开发者工具重新编译）清空上一次的想吃记录；
// 回前台属于 warm start，不会重复执行，短暂离开再回来仍保留选择
clearSelectedIngredients()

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
