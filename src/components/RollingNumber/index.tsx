import { View } from '@tarojs/components';
import './index.scss';

interface RollingNumberProps {
  value: number;
}

/** iOS 计步器风格数字：值变化时该位数字上滑淡入（150ms）。
 * 只渲染当前数字，不依赖 overflow 裁剪——weapp 玻璃容器（backdrop-filter）
 * 内裁剪会失效，0-9 映射条会整列溢出盖住页面。 */
function RollingNumber({ value }: RollingNumberProps) {
  const digits = String(Math.max(0, Math.floor(value))).split('');
  return (
    <View className='rolling-number'>
      {digits.map((digit, index) => (
        <View key={`${index}-${digit}`} className='rolling-number__digit'>
          {digit}
        </View>
      ))}
    </View>
  );
}

export default RollingNumber;
