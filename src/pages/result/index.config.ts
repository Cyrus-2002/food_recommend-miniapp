export default definePageConfig({
  navigationBarTitleText: '推荐结果',
  // 提前 100px 触发触底加载，避免用户滑到底部后才看到“加载更多”而出现空窗
  onReachBottomDistance: 100,
  enablePullDownRefresh: true,
  backgroundTextStyle: 'dark'
})
