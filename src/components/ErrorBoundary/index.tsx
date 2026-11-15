import { Component, ComponentType, PropsWithChildren, useRef } from 'react';
import { View } from '@tarojs/components';
import Taro, { useDidShow } from '@tarojs/taro';
import EmptyState from '../EmptyState';
import { readTheme, themeToVars } from '../../utils/theme';
import './index.scss';

const INDEX_PAGE = '/pages/index/index';

interface ErrorBoundaryState {
  hasError: boolean;
}

/**
 * 页面级错误兜底：渲染失败时给出可返回的出口，避免白屏。
 * 页面重新展示时自动复位，允许用户重试。
 */
export class ErrorBoundary extends Component<PropsWithChildren, ErrorBoundaryState> {
  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  state: ErrorBoundaryState = { hasError: false };

  componentDidCatch(error: Error) {
    // 保留错误信息便于定位，兜底 UI 由 render 提供
    console.error('[ErrorBoundary]', error);
  }

  reset = (): void => {
    this.setState({ hasError: false });
  };

  render() {
    if (this.state.hasError) {
      // 兜底态一次性读取主题（class 组件，无需响应式）
      return (
        <View style={themeToVars(readTheme())} className='page-shell page-error'>
          <EmptyState
            title='页面出了点问题'
            description='返回首页重试即可，已选食材和收藏不会丢失'
            actionText='返回首页'
            onAction={() => {
              Taro.switchTab({ url: INDEX_PAGE }).catch(() => {
                Taro.showToast({ title: '返回失败，请重试', icon: 'none' });
              });
            }}
          />
        </View>
      );
    }
    return this.props.children;
  }
}

export function withErrorBoundary<P extends object>(
  Page: ComponentType<P>,
): ComponentType<P> {
  function PageWithBoundary(props: P) {
    const boundaryRef = useRef<ErrorBoundary>(null);
    // 页面重新展示时复位，避免一次错误后永远停留在兜底页
    useDidShow(() => {
      boundaryRef.current?.reset();
    });
    return (
      <ErrorBoundary ref={boundaryRef}>
        <Page {...props} />
      </ErrorBoundary>
    );
  }

  PageWithBoundary.displayName = 'PageWithBoundary';
  return PageWithBoundary;
}
