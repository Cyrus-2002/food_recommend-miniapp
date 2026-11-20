import { useState } from 'react';
import { View, Text } from '@tarojs/components';
import Taro, { useDidShow, usePullDownRefresh } from '@tarojs/taro';
import { ingredientMap } from '../../data/ingredients';
import {
  buildShoppingText,
  clearCheckedShopping,
  clearShopping,
  groupShoppingByZone,
  readShopping,
  removeShoppingItem,
  toggleShoppingItem,
  type ShoppingItem,
} from '../../utils/shopping';
import { allowTap, releaseTap } from '../../utils/tap';
import { readAuth } from '../../utils/auth';
import { useRemoteApplied } from '../../utils/syncState';
import EmptyState from '../../components/EmptyState';
import LightToast, { useLightToast } from '../../components/LightToast';
import { withErrorBoundary } from '../../components/ErrorBoundary';
import { useThemeVars } from '../../utils/theme';
import './index.scss';

function Shopping() {
  const themeVars = useThemeVars();
  const [items, setItems] = useState<ShoppingItem[]>(readShopping);
  const { toast, show } = useLightToast();

  const refreshFromStorage = () => setItems(readShopping());

  useDidShow(refreshFromStorage);

  // 下拉刷新：重读购物清单
  usePullDownRefresh(() => {
    refreshFromStorage();
    Taro.stopPullDownRefresh();
  });
  useRemoteApplied(refreshFromStorage);

  const checkedCount = items.filter((item) => item.checked).length;
  const zones = groupShoppingByZone(items);

  const copyList = () => {
    if (items.length === 0 || !allowTap('shopping-copy', 400)) return;
    Taro.setClipboardData({ data: buildShoppingText(items) })
      .then(() => show('清单已复制，可以发给家人了'))
      .catch(() => {
        releaseTap('shopping-copy');
        Taro.showToast({ title: '复制失败，请手动记录', icon: 'none' });
      });
  };

  const clearChecked = () => {
    if (checkedCount === 0) return;
    clearCheckedShopping();
    setItems(readShopping());
    show(`已清除 ${checkedCount} 项已购食材`);
  };

  const clearAll = () => {
    if (items.length === 0) return;
    Taro.showModal({
      title: '清空购物清单',
      content: '将删除全部食材，确定继续？',
      confirmText: '清空',
      confirmColor: '#FF3B30',
    }).then((result) => {
      if (!result.confirm) return;
      clearShopping();
      setItems([]);
      show('清单已清空');
    }).catch(() => undefined);
  };

  // 购物清单属账号功能：未登录不可查看与使用
  if (!readAuth()) {
    return (
      <View style={themeVars} className='page-shell shopping-page'>
        <EmptyState
          icon='list'
          title='登录后使用购物清单'
          description='清单与微信身份绑定，登录后才能查看与添加食材'
          actionText='去登录'
          onAction={() => {
            Taro.navigateTo({ url: '/pages/login/index' }).catch(() => undefined);
          }}
        />
      </View>
    );
  }

  return (
    <View style={themeVars} className='page-shell shopping-page'>
      <View className='shopping-hero'>
        <Text className='shopping-hero__title'>购物清单</Text>
        <Text className='shopping-hero__summary'>
          {items.length > 0
            ? `共 ${items.length} 项 · 已购 ${checkedCount} 项`
            : '把还缺的食材放在一起，一次买齐'}
        </Text>
      </View>

      {items.length > 0 ? (
        <>
          <View className='shopping-actions'>
            <View className='shopping-actions__primary' hoverClass='press-text' onClick={copyList}>
              <Text>复制为文本</Text>
            </View>
            <View
              className={`shopping-actions__item ${checkedCount === 0 ? 'shopping-actions__item--disabled' : ''}`}
              hoverClass={checkedCount === 0 ? '' : 'press-text'}
              onClick={clearChecked}
            >
              <Text>清空已购</Text>
            </View>
            <View className='shopping-actions__danger' hoverClass='press-text' onClick={clearAll}>
              <Text>清空全部</Text>
            </View>
          </View>

          <View className='shopping-groups'>
            {zones.map((zone) => (
              <View className='shopping-zone' key={zone.key}>
                <Text className='shopping-zone__title'>{zone.label}</Text>
                <View className='shopping-zone__card'>
                  {zone.items.map((item) => {
                    const ingredient = ingredientMap[item.ingredientId];
                    return (
                      <View
                        className={`shopping-item ${item.checked ? 'shopping-item--checked' : ''}`}
                        key={item.ingredientId}
                      >
                        <View
                          className='shopping-item__toggle'
                          hoverClass='press-text'
                          onClick={() => {
                            toggleShoppingItem(item.ingredientId);
                            setItems(readShopping());
                          }}
                        >
                          <View className='shopping-item__checkbox'>
                            {item.checked ? <Text>✓</Text> : null}
                          </View>
                          <View className='shopping-item__main'>
                            <View className='shopping-item__line'>
                              <Text className='shopping-item__name'>{ingredient?.name ?? item.ingredientId}</Text>
                              <Text className='shopping-item__count'>
                                ×{item.fromRecipeIds.length} 菜谱需要
                              </Text>
                            </View>
                            <Text className='shopping-item__amount'>{item.amount}</Text>
                          </View>
                        </View>
                        <View
                          className='shopping-item__remove'
                          hoverClass='press-text'
                          onClick={() => {
                            removeShoppingItem(item.ingredientId);
                            setItems(readShopping());
                          }}
                        >
                          <Text>×</Text>
                        </View>
                      </View>
                    );
                  })}
                </View>
              </View>
            ))}
          </View>
        </>
      ) : (
        <EmptyState
          icon='list'
          title='清单还是空的'
          description='打开一道菜谱，把「还需购买」的食材加进来'
          actionText='去选食材'
          onAction={() => Taro.switchTab({ url: '/pages/index/index' })}
        />
      )}

      <View className='disclaimer'>用量来自不同菜谱时会并列展示，购买前请核对</View>
      <LightToast message={toast} visible={!!toast} />
    </View>
  );
}

export default withErrorBoundary(Shopping);
