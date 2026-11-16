// 微信自定义 tabBar 必须是自定义组件；Taro 会把该配置写入 custom-tab-bar/index.json。
// 缺少 component: true 时微信不会渲染 Dock，表现为底部菜单整体消失。
export default {
  component: true,
}
