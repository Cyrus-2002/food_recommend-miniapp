import { View, Text } from '@tarojs/components';
import './index.scss';

export type EmptyIcon = 'search' | 'list' | 'bookmark';

interface EmptyStateProps {
  title: string;
  description?: string;
  actionText?: string;
  onAction?: () => void;
  icon?: EmptyIcon;
}

/** 空态：大留白 + SF 风格场景插画（mask+主题变量，暗色自适应）+ 两行文案 */
export default function EmptyState({
  title,
  description,
  actionText,
  onAction,
  icon = 'list',
}: EmptyStateProps) {
  return (
    <View className='empty-state'>
      <View className={`empty-state__art empty-icon--${icon}`}>
        <View className='empty-state__art-main' />
        <View className='empty-state__art-accent' />
      </View>
      <Text className='empty-state__title'>{title}</Text>
      {description ? <Text className='empty-state__desc'>{description}</Text> : null}
      {actionText && onAction ? (
        <View className='empty-state__action' hoverClass='press-text' onClick={onAction}>
          <Text>{actionText}</Text>
        </View>
      ) : null}
    </View>
  );
}
