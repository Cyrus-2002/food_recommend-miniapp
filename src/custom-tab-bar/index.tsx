import { useEffect, useState } from 'react';
import { View, Text } from '@tarojs/components';
import Taro from '@tarojs/taro';
import './index.scss';

const TABS = [
  { pagePath: '/pages/index/index', text: '选食材', icon: 'list' },
  { pagePath: '/pages/mine/index', text: '我的', icon: 'bookmark' },
] as const;

const TAB_SYNC_EVENT = 'tabbar:select';

function currentTabIndex() {
  const pages = Taro.getCurrentPages();
  const route = `/${pages[pages.length - 1]?.route ?? ''}`;
  const index = TABS.findIndex((tab) => tab.pagePath === route);
  return index < 0 ? 0 : index;
}

/** iOS 26 悬浮玻璃胶囊 Dock（weapp custom-tab-bar；H5 走配置式 tabBar 兜底） */
export default function CustomTabBar() {
  const [selected, setSelected] = useState(currentTabIndex);

  // tab 页 onShow 同步选中态（跨端兜底通道，见 pages 的 useDidShow）
  useEffect(() => {
    const handler = (index: number) => setSelected(index);
    Taro.eventCenter.on(TAB_SYNC_EVENT, handler);
    return () => {
      Taro.eventCenter.off(TAB_SYNC_EVENT, handler);
    };
  }, []);

  const onTap = (index: number) => {
    if (index === selected) return;
    setSelected(index);
    Taro.eventCenter.trigger(TAB_SYNC_EVENT, index);
    Taro.switchTab({ url: TABS[index].pagePath }).catch(() => setSelected(currentTabIndex()));
  };

  return (
    <View className='tabbar-dock'>
      {TABS.map((tab, index) => {
        const active = index === selected;
        return (
          <View
            key={tab.pagePath}
            className={`tabbar-dock__item ${active ? 'tabbar-dock__item--active' : ''}`}
            onClick={() => onTap(index)}
          >
            <View className={`tabbar-dock__icon dock-icon--${tab.icon}`} />
            <Text className='tabbar-dock__text'>{tab.text}</Text>
          </View>
        );
      })}
    </View>
  );
}
