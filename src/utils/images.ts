import { DishImage, type Recipe } from '../data/types';
import { dishImageUrl } from '../data/dishImages';
import stirfry from '../assets/images/stirfry.jpg';
import braised from '../assets/images/braised.jpg';
import stew from '../assets/images/stew.jpg';
import steamedFish from '../assets/images/steamed-fish.jpg';
import soup from '../assets/images/soup.jpg';
import coldDish from '../assets/images/cold-dish.jpg';
import noodles from '../assets/images/noodles.jpg';
import riceBowl from '../assets/images/rice-bowl.jpg';
import egg from '../assets/images/egg.jpg';
import tofu from '../assets/images/tofu.jpg';
import mushroom from '../assets/images/mushroom.jpg';
import breakfast from '../assets/images/breakfast.jpg';

export const dishImageMap: Record<DishImage, string> = {
  stirfry,
  braised,
  stew,
  'steamed-fish': steamedFish,
  soup,
  'cold-dish': coldDish,
  noodles,
  'rice-bowl': riceBowl,
  egg,
  tofu,
  mushroom,
  breakfast,
};

/** 菜品图统一入口：专属图（云存储）优先，未生成/缺失时回退烹饪方式分类图 */
export function dishImageFor(recipe: Pick<Recipe, 'id' | 'image'>): string {
  return dishImageUrl[recipe.id] || dishImageMap[recipe.image];
}
