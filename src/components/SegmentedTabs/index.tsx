import { View, Text, ScrollView } from '@tarojs/components';
import { hapticLight } from '../../utils/haptics';
import './index.scss';

export interface SegTab {
  key: string;
  label: string;
  count?: number;
}

interface SegmentedTabsProps {
  tabs: SegTab[];
  active: string;
  onChange: (key: string) => void;
  variant?: 'sliding-thumb' | 'underline';
  /** 分类较多时横向滚动（固定 140rpx/项），否则等宽铺满 */
  scrollable?: boolean;
  /** 紧凑档：等分多段且标签较长时字号降一档，避免截断 */
  compact?: boolean;
}

/** iOS Segmented Control 统一组件：灰底胶囊 + 白色滑块（transform+spring）。
 * 切换触发 selection 档触觉；带 count 的项数字用等宽字体。 */
export default function SegmentedTabs({
  tabs,
  active,
  onChange,
  variant = 'sliding-thumb',
  scrollable = false,
  compact = false,
}: SegmentedTabsProps) {
  const activeIndex = Math.max(0, tabs.findIndex((tab) => tab.key === active));

  const handle = (key: string) => {
    if (key === active) return;
    hapticLight();
    onChange(key);
  };

  const thumbStyle = scrollable
    ? { width: '140rpx', transform: `translateX(${activeIndex * 140}rpx)` }
    : {
        width: `${100 / Math.max(1, tabs.length)}%`,
        transform: `translateX(${activeIndex * 100}%)`,
      };

  const inner = (
    <View
      className={`seg-tabs ${variant === 'underline' ? 'seg-tabs--underline' : ''} ${scrollable ? 'seg-tabs--scroll' : ''} ${compact ? 'seg-tabs--compact' : ''}`}
    >
      {variant === 'sliding-thumb' ? <View className='seg-tabs__thumb' style={thumbStyle} /> : null}
      {tabs.map((tab) => (
        <View
          key={tab.key}
          className={`seg-tabs__item ${active === tab.key ? 'seg-tabs__item--active' : ''} ${scrollable ? 'seg-tabs__item--fixed' : ''}`}
          hoverClass='press-text'
          onClick={() => handle(tab.key)}
        >
          <Text className='seg-tabs__label'>{tab.label}</Text>
          {typeof tab.count === 'number' ? <Text className='seg-tabs__count'>{tab.count}</Text> : null}
        </View>
      ))}
    </View>
  );

  return scrollable ? (
    <ScrollView scrollX className='seg-tabs-scroll' showScrollbar={false}>
      {inner}
    </ScrollView>
  ) : (
    inner
  );
}
