import { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, ScrollView } from '@tarojs/components';
import Taro, { useDidHide, useDidShow, useRouter, useUnload } from '@tarojs/taro';
import { recipeMap } from '../../data/recipes';
import { goBackSafely } from '../../utils/navigation';
import {
  clearCookingSession,
  readCookingSession,
  saveCookingSession,
  type CookingSession,
} from '../../utils/cookingSession';
import {
  formatSeconds,
  getNextStepIndex,
  getRemainingSeconds,
  getTimerProgress,
} from '../../utils/cooking';
import { trackEvent } from '../../utils/events';
import { ensureLogin } from '../../utils/auth';
import { allowTap, releaseTap } from '../../utils/tap';
import EmptyState from '../../components/EmptyState';
import LightToast, { useLightToast } from '../../components/LightToast';
import { withErrorBoundary } from '../../components/ErrorBoundary';
import { useThemeVars } from '../../utils/theme';
import './index.scss';

function setKeepScreen(keepScreenOn: boolean) {
  if (process.env.TARO_ENV !== 'weapp' || !Taro.canIUse('setKeepScreenOn')) return;
  try {
    Taro.setKeepScreenOn({ keepScreenOn }).catch(() => undefined);
  } catch {
    // 不支持时静默降级
  }
}

function vibrate(pattern: 'short' | 'long') {
  if (process.env.TARO_ENV !== 'weapp') return;
  try {
    if (pattern === 'short' && Taro.canIUse('vibrateShort')) {
      Taro.vibrateShort({ type: 'light' }).catch(() => undefined);
    }
    if (pattern === 'long' && Taro.canIUse('vibrateLong')) {
      Taro.vibrateLong().catch(() => undefined);
    }
  } catch {
    // 震动不可用时不影响计时
  }
}

function Cooking() {
  const router = useRouter();
  const themeVars = useThemeVars();
  const recipeId = router.params.id ?? '';
  const recipe = recipeMap[recipeId];
  const [initial] = useState<CookingSession>(() => {
    const session = readCookingSession();
    // 已完成或不属于本菜的会话视为新开始
    if (session?.recipeId === recipeId && session.status !== 'completed') return session;
    return {
      recipeId,
      stepIndex: 0,
      remainingSeconds: (recipe?.steps[0]?.minutes ?? 0) * 60,
      status: 'running',
      updatedAt: Date.now(),
    };
  });
  const [stepIndex, setStepIndex] = useState(initial.stepIndex);
  const [status, setStatus] = useState<CookingSession['status']>(initial.status);
  const [remainingSeconds, setRemainingSeconds] = useState(initial.remainingSeconds);
  const [completedStep, setCompletedStep] = useState<number | null>(null);
  const [showOverview, setShowOverview] = useState(false);
  const { toast, show } = useLightToast();

  const remainingRef = useRef(initial.remainingSeconds);
  const endsAtRef = useRef(
    initial.status === 'running' ? Date.now() + initial.remainingSeconds * 1000 : 0,
  );
  const stepIndexRef = useRef(stepIndex);
  const statusRef = useRef(status);
  const lastVibrationRef = useRef<number | null>(null);
  stepIndexRef.current = stepIndex;
  statusRef.current = status;

  const persist = useCallback(() => {
    if (!recipeId) return;
    saveCookingSession({
      recipeId,
      stepIndex: stepIndexRef.current,
      remainingSeconds: remainingRef.current,
      status: statusRef.current,
      updatedAt: Date.now(),
    });
  }, [recipeId]);

  useEffect(() => {
    persist();
  }, [stepIndex, status, persist]);

  useEffect(() => {
    if (recipe) setKeepScreen(status !== 'completed');
    return () => setKeepScreen(false);
  }, [recipe, status]);

  useDidShow(() => {
    if (statusRef.current !== 'completed') setKeepScreen(true);
  });

  useDidHide(() => {
    persist();
  });

  useUnload(() => {
    persist();
    setKeepScreen(false);
  });

  // 用目标结束时间戳计时，后台挂起或掉帧后仍准确
  useEffect(() => {
    if (!recipe || status !== 'running') return;
    if (recipe.steps[stepIndex].minutes <= 0) return;
    const tick = () => {
      const next = getRemainingSeconds(endsAtRef.current, Date.now());
      remainingRef.current = next;
      setRemainingSeconds(next);
      if (next > 0 && next <= 10 && lastVibrationRef.current !== next) {
        lastVibrationRef.current = next;
        vibrate('short');
      }
      if (next === 0) {
        setCompletedStep(stepIndexRef.current);
        setStatus('paused');
        vibrate('long');
      }
    };
    tick();
    const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, [recipe, status, stepIndex]);

  const startStep = (index: number) => {
    if (!recipe) return;
    const total = recipe.steps[index].minutes * 60;
    remainingRef.current = total;
    endsAtRef.current = Date.now() + total * 1000;
    lastVibrationRef.current = null;
    setRemainingSeconds(total);
    setStepIndex(index);
    setCompletedStep(null);
    setShowOverview(false);
    setStatus('running');
  };

  const togglePause = () => {
    if (status === 'running') {
      const next = getRemainingSeconds(endsAtRef.current, Date.now());
      remainingRef.current = next;
      setRemainingSeconds(next);
      endsAtRef.current = 0;
      setStatus('paused');
      return;
    }
    if (status === 'paused' && remainingRef.current > 0) {
      endsAtRef.current = Date.now() + remainingRef.current * 1000;
      setStatus('running');
    }
  };

  const finishCooking = () => {
    remainingRef.current = 0;
    setRemainingSeconds(0);
    setCompletedStep(null);
    setStatus('completed');
    trackEvent('cook_completed', { recipeId, stepCount: recipe?.steps.length ?? 0 });
  };

  const requestExit = () => {
    if (status === 'completed') {
      clearCookingSession();
      goBackSafely().catch(() => Taro.switchTab({ url: '/pages/index/index' }));
      return;
    }
    Taro.showModal({
      title: '做菜进行中',
      content: '确定退出？当前步骤和倒计时进度会为你保留。',
      confirmText: '退出',
      cancelText: '继续做饭',
    }).then((result) => {
      if (!result.confirm) return;
      persist();
      goBackSafely().catch(() => Taro.switchTab({ url: '/pages/index/index' }));
    }).catch(() => undefined);
  };

  if (!recipe) {
    return (
      <View style={themeVars} className='page-shell cooking-page'>
        <EmptyState
          title='没有找到这道菜'
          description='菜谱可能已经下架，返回后重新选择'
          actionText='返回'
          onAction={() => goBackSafely()}
        />
      </View>
    );
  }

  const step = recipe.steps[stepIndex];
  const totalSeconds = step.minutes * 60;
  const urgent = status === 'running' && remainingSeconds > 0 && remainingSeconds <= 10;
  const progress = getTimerProgress(remainingSeconds, totalSeconds);
  const ringColor = urgent ? 'var(--c-danger)' : 'var(--c-accent)';

  if (status === 'completed') {
    return (
      <View style={themeVars} className='page-shell cooking-page cooking-page--completed'>
        <View className='cook-complete'>
          <View className='cook-complete__mark'>✓</View>
          <Text className='cook-complete__title'>做好了，开饭吧</Text>
          <Text className='cook-complete__name'>{recipe.name}</Text>
          <Text className='cook-complete__desc'>共完成 {recipe.steps.length} 个步骤</Text>
          <View
            className='cook-complete__primary'
            hoverClass='press-button'
            onClick={() => {
              if (!ensureLogin()) return;
              if (!allowTap('cooking-go-publish')) return;
              trackEvent('cook_share_intent', { recipeId });
              Taro.navigateTo({
                url: `/pages/community/publish/index?recipeId=${recipe.id}`,
              }).catch(() => {
                releaseTap('cooking-go-publish');
                show('打开失败，请重试');
              });
            }}
          >
            <Text>晒作品</Text>
          </View>
          <View className='cook-complete__secondary' hoverClass='press-text' onClick={requestExit}>
            <Text>返回菜谱</Text>
          </View>
        </View>
        <LightToast message={toast} visible={!!toast} />
      </View>
    );
  }

  return (
    <View style={themeVars} className='page-shell cooking-page'>
      <View className='cook-nav'>
        <View className='cook-nav__exit' hoverClass='press-text' onClick={requestExit}>
          <Text>退出</Text>
        </View>
        <Text className='cook-nav__title'>{recipe.name}</Text>
        <View className='cook-nav__overview' hoverClass='press-text' onClick={() => setShowOverview(true)}>
          <Text>步骤</Text>
        </View>
      </View>

      <View className='cook-progress'>
        <Text className='cook-progress__count'>
          第 {stepIndex + 1} / {recipe.steps.length} 步
        </Text>
        <View className='cook-progress__dots'>
          {recipe.steps.map((_, index) => (
            <View
              key={`dot-${index}`}
              className={`cook-progress__dot ${index <= stepIndex ? 'cook-progress__dot--done' : ''}`}
            />
          ))}
        </View>
      </View>

      <View className='cook-current'>
        <Text className='cook-current__text'>{step.text}</Text>
        <View className='cook-current__badges'>
          {recipe.tips.heat ? <Text className='cook-current__badge'>火候 · {recipe.tips.heat}</Text> : null}
          {step.minutes > 0 ? <Text className='cook-current__badge'>约 {step.minutes} 分钟</Text> : null}
        </View>
      </View>

      {totalSeconds > 0 ? (
        <View className={`cook-timer ${urgent ? 'cook-timer--urgent' : ''}`}>
          <View
            className='cook-timer__ring'
            style={{
              background: `conic-gradient(${ringColor} ${progress * 360}deg, var(--c-surface-2) 0deg)`,
            }}
          >
            <View className='cook-timer__inner'>
              <Text className='cook-timer__value'>{formatSeconds(remainingSeconds)}</Text>
              <Text className='cook-timer__label'>{status === 'paused' ? '已暂停' : '剩余时间'}</Text>
            </View>
          </View>
        </View>
      ) : (
        <View className='cook-timer__empty'>
          <Text>这一步不需要计时</Text>
        </View>
      )}

      <View className='cook-controls'>
        <View
          className={`cook-controls__side ${stepIndex === 0 ? 'cook-controls__side--disabled' : ''}`}
          hoverClass={stepIndex === 0 ? '' : 'press-text'}
          onClick={() => {
            if (stepIndex > 0) startStep(getNextStepIndex(stepIndex, recipe.steps.length, -1));
          }}
        >
          <Text>上一步</Text>
        </View>
        <View className='cook-controls__primary' hoverClass='press-button' onClick={togglePause}>
          <Text>{status === 'running' ? '暂停' : '继续'}</Text>
        </View>
        <View
          className='cook-controls__side'
          hoverClass='press-text'
          onClick={() => {
            if (stepIndex < recipe.steps.length - 1) {
              startStep(getNextStepIndex(stepIndex, recipe.steps.length, 1));
            } else {
              setCompletedStep(stepIndex);
            }
          }}
        >
          <Text>{stepIndex === recipe.steps.length - 1 ? '完成' : '下一步'}</Text>
        </View>
      </View>

      {completedStep !== null ? (
        <View className='cook-modal'>
          <View className='cook-modal__mask' />
          <View className='cook-modal__card'>
            <Text className='cook-modal__title'>第 {completedStep + 1} 步完成</Text>
            <Text className='cook-modal__desc'>
              {completedStep < recipe.steps.length - 1 ? '准备好后进入下一步' : '所有步骤都完成了'}
            </Text>
            <View
              className='cook-modal__button'
              hoverClass='press-button'
              onClick={() => {
                if (completedStep < recipe.steps.length - 1) startStep(completedStep + 1);
                else finishCooking();
              }}
            >
              <Text>{completedStep < recipe.steps.length - 1 ? '下一步' : '完成做饭'}</Text>
            </View>
          </View>
        </View>
      ) : null}

      {showOverview ? (
        <View className='cook-sheet'>
          <View className='cook-sheet__mask' onClick={() => setShowOverview(false)} />
          <View className='cook-sheet__panel'>
            <View className='cook-sheet__head'>
              <Text>全部步骤</Text>
              <View className='cook-sheet__close' hoverClass='press-text' onClick={() => setShowOverview(false)}>
                <Text>收起</Text>
              </View>
            </View>
            <ScrollView scrollX className='cook-sheet__scroll' showScrollbar={false}>
              <View className='cook-sheet__list'>
                {recipe.steps.map((item, index) => (
                  <View
                    key={`overview-${index}`}
                    className={`cook-sheet__step ${index === stepIndex ? 'cook-sheet__step--active' : ''}`}
                    hoverClass='press-card'
                    onClick={() => startStep(index)}
                  >
                    <Text className='cook-sheet__number'>{index + 1}</Text>
                    <Text className='cook-sheet__text'>{item.text}</Text>
                    <Text className='cook-sheet__time'>约 {item.minutes} 分钟</Text>
                  </View>
                ))}
              </View>
            </ScrollView>
          </View>
        </View>
      ) : null}
    </View>
  );
}

export default withErrorBoundary(Cooking);
