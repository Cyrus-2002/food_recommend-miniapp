import Taro from '@tarojs/taro';

interface ShareCardData {
  recipeName: string;
  matchedMain: number;
  mainCount: number;
  missingCount: number;
}

type CanvasOption = Parameters<typeof Taro.canvasToTempFilePath>[0];

function shorten(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

/** 微信端离屏生成 5:4 分享卡；不支持或失败时返回 undefined，由调用方回退菜品图 */
export async function createRecipeShareImage(data: ShareCardData): Promise<string | undefined> {
  if (
    process.env.TARO_ENV !== 'weapp' ||
    !Taro.canIUse('createOffscreenCanvas') ||
    !Taro.canIUse('canvasToTempFilePath')
  ) {
    return undefined;
  }
  try {
    const canvas = Taro.createOffscreenCanvas({ type: '2d', width: 500, height: 400 });
    const context = canvas.getContext('2d') as CanvasRenderingContext2D;
    context.fillStyle = '#F2F2F7';
    context.fillRect(0, 0, 500, 400);
    context.fillStyle = '#FF6B35';
    context.fillRect(0, 0, 500, 12);
    context.fillStyle = '#FFFFFF';
    context.fillRect(28, 48, 444, 310);
    context.fillStyle = '#0A0A0C';
    context.font = 'bold 26px sans-serif';
    context.fillText('这菜能做吗', 52, 98);
    context.font = 'bold 34px sans-serif';
    context.fillText(shorten(data.recipeName, 12), 52, 166);
    context.fillStyle = '#6E6E73';
    context.font = '22px sans-serif';
    context.fillText(`主料已备 ${data.matchedMain}/${data.mainCount} 样`, 52, 220);
    context.fillStyle = data.missingCount === 0 ? '#217A38' : '#C2410C';
    context.font = 'bold 24px sans-serif';
    context.fillText(
      data.missingCount === 0 ? '食材齐全，一起开做' : `就差 ${data.missingCount} 样，补齐就能做`,
      52,
      280,
    );
    context.fillStyle = '#AEAEB2';
    context.font = '18px sans-serif';
    context.fillText('勾选食材，看看今天能做什么', 52, 330);
    const result = await Taro.canvasToTempFilePath({
      canvas: canvas as unknown as CanvasOption['canvas'],
      width: 500,
      height: 400,
      destWidth: 500,
      destHeight: 400,
      fileType: 'png',
    });
    return result.tempFilePath;
  } catch {
    return undefined;
  }
}
