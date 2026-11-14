import { View, Text } from '@tarojs/components';
import './index.scss';

interface EmptyStateProps {
  title: string;
  description?: string;
  actionText?: string;
  onAction?: () => void;
}

export default function EmptyState({
  title,
  description,
  actionText,
  onAction,
}: EmptyStateProps) {
  return (
    <View className='empty-state'>
      <View className='empty-state__art'>
        <View className='empty-state__inner' />
      </View>
      <Text className='empty-state__title'>{title}</Text>
      {description ? <Text className='empty-state__desc'>{description}</Text> : null}
      {actionText && onAction ? (
        <View className='empty-state__action' hoverClass='press-button' onClick={onAction}>
          <Text>{actionText}</Text>
        </View>
      ) : null}
    </View>
  );
}
