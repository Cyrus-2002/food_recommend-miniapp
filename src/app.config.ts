export default defineAppConfig({
  pages: [
    'pages/index/index',
    'pages/result/index',
    'pages/detail/index',
    'pages/mine/index'
  ],
  window: {
    backgroundTextStyle: 'light',
    navigationBarBackgroundColor: '#FFF7EE',
    navigationBarTitleText: '这菜能做吗',
    navigationBarTextStyle: 'black',
    backgroundColor: '#FFF7EE'
  },
  tabBar: {
    color: '#9A8B80',
    selectedColor: '#E4572E',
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
