import { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text } from '@tarojs/components';
import './index.scss';

interface LightToastProps {
  message: string;
  visible: boolean;
}

/** 页内轻量提示：顶部小胶囊下滑出现，2s 自动消失（错误场景仍用 Taro.showToast） */
export default function LightToast({ message, visible }: LightToastProps) {
  return (
    <View className={`light-toast ${visible ? 'light-toast--show' : ''}`} aria-hidden={!visible}>
      <View className='light-toast__pill'>
        <Text>{message}</Text>
      </View>
    </View>
  );
}

export function useLightToast(duration = 2000) {
  const [toast, setToast] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = useCallback(
    (message: string) => {
      setToast(message);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setToast(''), duration);
    },
    [duration],
  );

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  return { toast, show };
}
