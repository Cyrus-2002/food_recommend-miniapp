import { useEffect, useState } from 'react';
import { View, Text } from '@tarojs/components';
import Taro from '@tarojs/taro';
import { DATA_CHANGED_EVENT, REMOTE_APPLIED_EVENT } from '../utils/syncState';
import { readSelected, readVisibleFridgeList } from '../utils/storage';
import { normalizeIngredientIds } from '../data/ingredients';
import { allowTap, releaseTap } from '../utils/tap';
import { hapticLight } from '../utils/haptics';
import { remindLoginForRecommendation } from '../utils/auth';
import { readTheme, themeToVars } from '../utils/theme';
import RollingNumber from '../components/RollingNumber';
import './index.scss';

const TABS = [
  { pagePath: '/pages/index/index', text: '选食材', icon: 'list' },
  { pagePath: '/pages/mine/index', text: '我的', icon: 'bookmark' },
] as const;

const TAB_SYNC_EVENT = 'tabbar:select';

/** 计数徽标 = 想吃 ∪ 冰箱（未登录不含冰箱）归一后的食材总数，与「开始摇滚」实际用的池一致 */
function readCombinedCount(): number {
  return normalizeIngredientIds([...readSelected(), ...readVisibleFridgeList()]).length;
}

function currentTabIndex() {
  const pages = Taro.getCurrentPages();
  const route = `/${pages[pages.length - 1]?.route ?? ''}`;
  const index = TABS.findIndex((tab) => tab.pagePath === route);
  return index < 0 ? 0 : index;
}

/** iOS 26 悬浮玻璃胶囊 Dock（weapp custom-tab-bar；H5 走配置式 tabBar 兜底）。
 * 首页（selected === 0）在两个 tab 之间承载主操作「开始摇滚吧！」，
 * 替代原先悬浮在 Dock 之上的独立 CTA 条，底部只保留一层悬浮元素。 */
export default function CustomTabBar() {
  const [selected, setSelected] = useState(currentTabIndex);
  const [count, setCount] = useState(readCombinedCount);
  const [themeVars, setThemeVars] = useState(() => themeToVars(readTheme()));

  const refreshCount = () => {
    setCount(readCombinedCount());
  };

  // tab 页 onShow 同步选中态与已选数量；本地保存/云同步落盘都会刷新计数
  useEffect(() => {
    const selectHandler = (index: number) => {
      setSelected(index);
      refreshCount();
      // 从外观页返回时经此通道刷新主题
      setThemeVars(themeToVars(readTheme()));
    };
    Taro.eventCenter.on(TAB_SYNC_EVENT, selectHandler);
    Taro.eventCenter.on(DATA_CHANGED_EVENT, refreshCount);
    Taro.eventCenter.on(REMOTE_APPLIED_EVENT, refreshCount);
    return () => {
      Taro.eventCenter.off(TAB_SYNC_EVENT, selectHandler);
      Taro.eventCenter.off(DATA_CHANGED_EVENT, refreshCount);
      Taro.eventCenter.off(REMOTE_APPLIED_EVENT, refreshCount);
    };
  }, []);

  const onTap = (index: number) => {
    if (index === selected) return;
    hapticLight();
    setSelected(index);
    Taro.eventCenter.trigger(TAB_SYNC_EVENT, index);
    Taro.switchTab({ url: TABS[index].pagePath }).catch(() => setSelected(currentTabIndex()));
  };

  const goResult = async () => {
    if (count === 0) return;
    if (!allowTap('dock-go-result')) return;
    // 未登录不阻断推荐，只提示登录后可用冰箱提升准确度
    const proceed = await remindLoginForRecommendation();
    if (!proceed) {
      releaseTap('dock-go-result');
      return;
    }
    Taro.navigateTo({ url: '/pages/result/index' }).catch(() => {
      releaseTap('dock-go-result');
      Taro.showToast({ title: '打开失败，请重试', icon: 'none' });
    });
  };

  const renderTab = (index: number) => {
    const tab = TABS[index];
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
  };

  return (
    <View className='tabbar-dock' style={themeVars}>
      {renderTab(0)}
      {selected === 0 ? (
        <View
          className={`dock-cta ${count === 0 ? 'dock-cta--disabled' : ''}`}
          hoverClass={count === 0 ? '' : 'press-button'}
          onClick={goResult}
        >
          <View className='dock-cta__count'>
            <RollingNumber value={count} />
          </View>
          <Text className='dock-cta__label'>开始摇滚吧！</Text>
        </View>
      ) : null}
      {renderTab(1)}
    </View>
  );
}
