import { View } from '@tarojs/components';
import './index.scss';

const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

interface RollingNumberProps {
  value: number;
}

/** iOS 计步器风格滚动数字：数字位变化时旧数字滑出、新数字滑入（150ms 位移过渡）。
 * 纯 CSS transform：外层 overflow hidden，内层 0-9 纵向映射条按位 translateY 偏移。
 * 数字位用 View + 显式 flex column 堆叠——weapp 的 text 行内语义不稳，
 * 依赖块级化会导致 0-9 横向铺开；字号/颜色/字重由外部容器继承。 */
function RollingNumber({ value }: RollingNumberProps) {
  const digits = String(Math.max(0, Math.floor(value))).split('');
  return (
    <View className='rolling-number'>
      {digits.map((digit, index) => (
        <View key={index} className='rolling-number__cell'>
          <View
            className='rolling-number__strip'
            style={{ transform: `translateY(-${Number(digit) * 10}%)` }}
          >
            {DIGITS.map((item) => (
              <View key={item} className='rolling-number__digit'>
                {item}
              </View>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

export default RollingNumber;
