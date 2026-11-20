import { useRef, useState, type ReactNode } from 'react';
import { View, Text, Image } from '@tarojs/components';
import { usePageScroll } from '@tarojs/taro';
import { hapticLight } from '../../utils/haptics';
import './index.scss';

// 与首页一致的大标题收缩阈值（px）
const COLLAPSE_THRESHOLD = 80;

interface CollapsingHeaderProps {
  title: string;
  summary?: string;
  avatar?: string;
  right?: ReactNode;
  onCollapse?: (collapsed: boolean) => void;
}

/** iOS Large Title 收缩的通用吸顶迷你条：复用首页 nav-glass 玻璃质感与阈值逻辑。
 * 滚动越过阈值时淡入，收缩瞬间触发一次 light 触觉（ref 防连续触发）。
 * 注意：自身 backdrop-filter 会为 fixed 后代创建 containing block，
 * 故只渲染普通流内子节点，下拉面板等 fixed 元素须放在页面级。 */
export default function CollapsingHeader({
  title,
  summary,
  avatar,
  right,
  onCollapse,
}: CollapsingHeaderProps) {
  const [collapsed, setCollapsed] = useState(false);
  const collapsedRef = useRef(false);

  usePageScroll(({ scrollTop }) => {
    const next = scrollTop > COLLAPSE_THRESHOLD;
    if (next === collapsedRef.current) return;
    collapsedRef.current = next;
    if (next) hapticLight();
    setCollapsed(next);
    onCollapse?.(next);
  });

  return (
    <View className={`collapsing-header ${collapsed ? 'collapsing-header--show' : ''}`}>
      {avatar ? <Image className='collapsing-header__avatar' src={avatar} mode='aspectFill' /> : null}
      <View className='collapsing-header__text'>
        <Text className='collapsing-header__title'>{title}</Text>
        {summary ? <Text className='collapsing-header__summary'>{summary}</Text> : null}
      </View>
      {right ? <View className='collapsing-header__right'>{right}</View> : null}
    </View>
  );
}
