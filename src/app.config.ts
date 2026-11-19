// H5 不解析 theme.json 的 @变量引用（仅微信端支持），窗口/导航色走字面值；
// weapp 端引用 theme.json 变量以获得完整暗色模式。
const isH5 = process.env.TARO_ENV === 'h5'
const themeColor = (hex: string, name: string) => (isH5 ? hex : `@${name}`)

export default defineAppConfig({
  pages: [
    'pages/index/index',
    'pages/result/index',
    'pages/detail/index',
    'pages/mine/index',
    'pages/fridge/index',
    'pages/community/publish/index',
    'pages/community/mine/index',
    'pages/community/detail/index',
    'pages/cooking/index',
    'pages/shopping/index',
    'pages/profile/index',
    'pages/appearance/index',
    'pages/login/index'
  ],
  darkmode: true,
  themeLocation: 'theme.json',
  window: {
    backgroundTextStyle: isH5 ? 'dark' : '@bgTxtStyle',
    navigationBarBackgroundColor: themeColor('#F2F2F7', 'navBgColor'),
    navigationBarTitleText: '做菜啦',
    navigationBarTextStyle: isH5 ? 'black' : '@navTxtStyle',
    backgroundColor: themeColor('#F2F2F7', 'bgColor')
  },
  tabBar: {
    // weapp 走 custom-tab-bar 悬浮玻璃 Dock；H5 无该机制，保留配置式 tabBar 兜底
    custom: !isH5,
    color: '#8E8E93',
    selectedColor: '#FF6B35',
    backgroundColor: '#FFFFFF',
    borderStyle: 'white',
    list: [
      {
        pagePath: 'pages/index/index',
        text: '选食材',
        iconPath: 'assets/tabbar/select-normal.png',
        selectedIconPath: 'assets/tabbar/select-selected.png'
      },
      {
        pagePath: 'pages/mine/index',
        text: '我的',
        iconPath: 'assets/tabbar/mine-normal.png',
        selectedIconPath: 'assets/tabbar/mine-selected.png'
      }
    ]
  }
})
