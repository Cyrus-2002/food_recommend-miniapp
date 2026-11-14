import type { Ingredient, IngredientCategory } from './types';

const ing = (
  id: string,
  name: string,
  category: Ingredient['category'],
  popularity: number,
  aliases: string[] = [],
): Ingredient => ({ id, name, category, popularity, aliases });

export const ingredients: Ingredient[] = [
  // 蔬菜
  ing('v_tomato', '西红柿', 'vegetable', 98, ['番茄']),
  ing('v_potato', '土豆', 'vegetable', 97, ['马铃薯', '洋芋']),
  ing('v_cucumber', '黄瓜', 'vegetable', 90, ['青瓜']),
  ing('v_eggplant', '茄子', 'vegetable', 86, ['矮瓜']),
  ing('v_cabbage', '白菜', 'vegetable', 86, ['大白菜', '黄芽白']),
  ing('v_cabbage_head', '卷心菜', 'vegetable', 84, ['包菜', '圆白菜', '洋白菜']),
  ing('v_bokchoy', '小白菜', 'vegetable', 82, ['青菜', '小油菜', '上海青', '油菜']),
  ing('v_youmaicai', '油麦菜', 'vegetable', 64, ['莜麦菜']),
  ing('v_spinach', '菠菜', 'vegetable', 78),
  ing('v_lettuce', '生菜', 'vegetable', 84, ['球生菜']),
  ing('v_carrot', '胡萝卜', 'vegetable', 86, ['红萝卜']),
  ing('v_onion', '洋葱', 'vegetable', 82, ['圆葱']),
  ing('v_green_pepper', '青椒', 'vegetable', 90, ['柿子椒', '菜椒']),
  ing('v_red_pepper', '红椒', 'vegetable', 60, ['彩椒', '甜椒']),
  ing('v_celery', '芹菜', 'vegetable', 74, ['西芹']),
  ing('v_bean_sprout', '豆芽', 'vegetable', 72, ['绿豆芽', '黄豆芽']),
  ing('v_cauliflower', '菜花', 'vegetable', 72, ['花菜', '花椰菜']),
  ing('v_broccoli', '西兰花', 'vegetable', 80, ['青花菜', '绿花菜']),
  ing('v_summer_squash', '西葫芦', 'vegetable', 66, ['角瓜']),
  ing('v_winter_melon', '冬瓜', 'vegetable', 66),
  ing('v_pumpkin', '南瓜', 'vegetable', 62, ['倭瓜']),
  ing('v_lotus_root', '莲藕', 'vegetable', 66, ['藕']),
  ing('v_bamboo_shoot', '竹笋', 'vegetable', 56, ['春笋', '冬笋']),
  ing('v_garlic_sprout', '蒜苗', 'vegetable', 60, ['青蒜']),
  ing('v_chive', '韭菜', 'vegetable', 72),
  ing('v_cilantro', '香菜', 'vegetable', 70, ['芫荽']),
  ing('v_pea', '豌豆', 'vegetable', 50),
  ing('v_corn', '玉米', 'vegetable', 74, ['甜玉米']),
  ing('v_yam', '山药', 'vegetable', 66),
  ing('v_radish', '白萝卜', 'vegetable', 76, ['萝卜']),
  ing('v_green_bean', '豆角', 'vegetable', 80, ['四季豆', '芸豆']),
  ing('v_okra', '秋葵', 'vegetable', 46),
  ing('v_bitter_melon', '苦瓜', 'vegetable', 52, ['凉瓜']),
  ing('v_loofah', '丝瓜', 'vegetable', 56),
  ing('v_water_spinach', '空心菜', 'vegetable', 66, ['通菜']),
  ing('v_baby_cabbage', '娃娃菜', 'vegetable', 66),
  ing('v_lettuce_stem', '莴笋', 'vegetable', 52, ['青笋']),
  ing('v_garlic_bolt', '蒜苔', 'vegetable', 80, ['蒜薹']),
  ing('v_sour_cabbage', '酸菜', 'vegetable', 60, ['东北酸菜']),

  // 肉类
  ing('m_pork_belly', '五花肉', 'meat', 90, ['三层肉']),
  ing('m_pork_lean', '猪瘦肉', 'meat', 88, ['里脊肉', '猪里脊']),
  ing('m_minced_pork', '猪肉末', 'meat', 84, ['猪肉馅', '肉馅']),
  ing('m_pork_rib', '排骨', 'meat', 88, ['猪排骨']),
  ing('m_beef', '牛肉', 'meat', 86, ['牛里脊']),
  ing('m_beef_brisket', '牛腩', 'meat', 72),
  ing('m_beef_slice', '肥牛卷', 'meat', 66, ['肥牛']),
  ing('m_beef_mince', '牛肉末', 'meat', 46, ['牛肉馅']),
  ing('m_lamb', '羊肉', 'meat', 56, ['羊腿肉']),
  ing('m_lamb_slice', '羊肉卷', 'meat', 42),
  ing('m_sausage', '香肠', 'meat', 70, ['腊肠']),
  ing('m_ham', '火腿', 'meat', 52, ['火腿片']),
  ing('m_pork_hock', '猪蹄', 'meat', 56, ['猪手']),
  ing('m_meatball', '猪肉丸', 'meat', 56, ['肉丸', '丸子']),

  // 禽蛋
  ing('p_egg', '鸡蛋', 'poultryEgg', 100, ['土鸡蛋']),
  ing('p_chicken_leg', '鸡腿', 'poultryEgg', 86, ['鸡腿肉']),
  ing('p_chicken_breast', '鸡胸肉', 'poultryEgg', 76, ['鸡胸']),
  ing('p_chicken_wing', '鸡翅', 'poultryEgg', 84, ['鸡中翅']),
  ing('p_whole_chicken', '整鸡', 'poultryEgg', 60, ['三黄鸡']),
  ing('p_duck', '鸭肉', 'poultryEgg', 46, ['鸭腿']),
  ing('p_quail_egg', '鹌鹑蛋', 'poultryEgg', 40),
  ing('p_century_egg', '皮蛋', 'poultryEgg', 56, ['松花蛋']),

  // 水产
  ing('f_bass', '鲈鱼', 'seafood', 66),
  ing('f_crucian', '鲫鱼', 'seafood', 56, ['鲫瓜子']),
  ing('f_grass_carp', '草鱼', 'seafood', 60, ['鲩鱼']),
  ing('f_hairtail', '带鱼', 'seafood', 62, ['刀鱼']),
  ing('f_basa', '龙利鱼柳', 'seafood', 56, ['巴沙鱼']),
  ing('f_shrimp', '虾仁', 'seafood', 80),
  ing('f_prawn', '基围虾', 'seafood', 66, ['大虾', '明虾']),
  ing('f_squid', '鱿鱼', 'seafood', 50),
  ing('f_clam', '蛤蜊', 'seafood', 46, ['花蛤']),
  ing('f_scallop', '扇贝', 'seafood', 42),
  ing('f_kelp', '海带', 'seafood', 56, ['海带丝', '昆布']),
  ing('f_dried_shrimp', '虾皮', 'seafood', 60),
  ing('f_seaweed', '紫菜', 'seafood', 66),
  ing('f_fish_ball', '鱼丸', 'seafood', 50),

  // 豆制品
  ing('s_tofu', '豆腐', 'soy', 88, ['老豆腐', '北豆腐']),
  ing('s_silken_tofu', '嫩豆腐', 'soy', 76, ['内酯豆腐', '南豆腐']),
  ing('s_dried_tofu', '豆干', 'soy', 70, ['香干', '豆腐干']),
  ing('s_tofu_skin', '豆皮', 'soy', 58, ['千张', '百叶']),
  ing('s_yuba', '腐竹', 'soy', 60),

  // 主食
  ing('g_rice', '大米', 'staple', 96, ['米饭', '米']),
  ing('g_noodle', '面条', 'staple', 94, ['挂面', '手擀面']),
  ing('g_flour', '面粉', 'staple', 76, ['中筋面粉']),
  ing('g_dumpling_wrapper', '饺子皮', 'staple', 66),
  ing('g_rice_noodle', '米粉', 'staple', 56, ['米线']),
  ing('g_vermicelli', '粉丝', 'staple', 66, ['龙口粉丝']),
  ing('g_rice_cake', '年糕', 'staple', 56),
  ing('g_millet', '小米', 'staple', 52),

  // 菌菇
  ing('h_shitake', '香菇', 'mushroom', 82, ['冬菇']),
  ing('h_enoki', '金针菇', 'mushroom', 72),
  ing('h_oyster_mushroom', '平菇', 'mushroom', 56, ['秀珍菇']),
  ing('h_wood_ear', '木耳', 'mushroom', 72, ['黑木耳']),
  ing('h_white_fungus', '银耳', 'mushroom', 46, ['白木耳']),
  ing('h_king_oyster', '杏鲍菇', 'mushroom', 66),
  ing('h_button', '口蘑', 'mushroom', 52, ['白蘑菇']),

  // 调味料（默认家中常备）
  ing('c_salt', '盐', 'seasoning', 100, ['食盐']),
  ing('c_oil', '食用油', 'seasoning', 100, ['花生油', '菜籽油']),
  ing('c_light_soy', '生抽', 'seasoning', 98, ['酱油']),
  ing('c_dark_soy', '老抽', 'seasoning', 88),
  ing('c_oyster_sauce', '蚝油', 'seasoning', 86),
  ing('c_cooking_wine', '料酒', 'seasoning', 88, ['黄酒']),
  ing('c_sugar', '白糖', 'seasoning', 90, ['砂糖']),
  ing('c_rock_sugar', '冰糖', 'seasoning', 76),
  ing('c_vinegar', '陈醋', 'seasoning', 84, ['香醋']),
  ing('c_rice_vinegar', '米醋', 'seasoning', 60, ['白醋']),
  ing('c_black_pepper', '黑胡椒', 'seasoning', 66),
  ing('c_white_pepper', '白胡椒粉', 'seasoning', 66, ['胡椒粉']),
  ing('c_sichuan_pepper', '花椒', 'seasoning', 74),
  ing('c_chili', '辣椒面', 'seasoning', 62, ['辣椒粉']),
  ing('c_dried_chili', '干辣椒', 'seasoning', 80, ['辣椒段']),
  ing('c_doubanjiang', '豆瓣酱', 'seasoning', 76, ['郫县豆瓣']),
  ing('c_starch', '淀粉', 'seasoning', 86, ['生粉']),
  ing('c_sesame_oil', '香油', 'seasoning', 78, ['芝麻油']),
  ing('c_scallion', '小葱', 'seasoning', 98, ['香葱', '葱']),
  ing('c_ginger', '生姜', 'seasoning', 96, ['姜']),
  ing('c_garlic', '大蒜', 'seasoning', 96, ['蒜']),
  ing('c_chicken_essence', '鸡精', 'seasoning', 66),
  ing('c_sesame', '白芝麻', 'seasoning', 60, ['芝麻']),
  ing('c_chili_oil', '辣椒油', 'seasoning', 66, ['红油']),
  ing('c_ketchup', '番茄酱', 'seasoning', 64),
  ing('c_curry', '咖喱块', 'seasoning', 56, ['咖喱']),
  ing('c_cumin', '孜然', 'seasoning', 60),
  ing('c_five_spice', '五香粉', 'seasoning', 52),
  ing('c_sweet_bean_sauce', '甜面酱', 'seasoning', 54),
  ing('c_douchi', '豆豉', 'seasoning', 52),
  ing('c_star_anise', '八角', 'seasoning', 70, ['大料']),
  ing('c_beer', '啤酒', 'seasoning', 50),
];

export const ingredientMap: Record<string, Ingredient> = ingredients.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<string, Ingredient>,
);

export const categoryMeta: { key: IngredientCategory; label: string }[] = [
  { key: 'vegetable', label: '蔬菜' },
  { key: 'meat', label: '肉类' },
  { key: 'poultryEgg', label: '禽蛋' },
  { key: 'seafood', label: '水产' },
  { key: 'soy', label: '豆制品' },
  { key: 'staple', label: '主食' },
  { key: 'mushroom', label: '菌菇' },
  { key: 'seasoning', label: '调味料' },
];

/** 调味料豁免清单：盐、油、生抽、糖等基础调味料默认视为家中常备，不参与缺失计算 */
export const PANTRY_SEASONING_IDS: string[] = [
  'c_salt',
  'c_oil',
  'c_light_soy',
  'c_dark_soy',
  'c_sugar',
  'c_rock_sugar',
  'c_vinegar',
  'c_rice_vinegar',
  'c_cooking_wine',
  'c_starch',
  'c_oyster_sauce',
  'c_sesame_oil',
  'c_scallion',
  'c_ginger',
  'c_garlic',
  'c_black_pepper',
  'c_white_pepper',
  'c_sichuan_pepper',
  'c_chili',
  'c_dried_chili',
  'c_chili_oil',
  'c_sesame',
  'c_chicken_essence',
  'c_cumin',
  'c_five_spice',
  'c_star_anise',
];

const pantrySeasoningSet = new Set(PANTRY_SEASONING_IDS);

/** 未列入豁免清单的调味料（豆瓣酱、咖喱块、番茄酱、甜面酱、豆豉、啤酒）仍需购买 */
export const isPantrySeasoning = (ingredientId: string): boolean =>
  pantrySeasoningSet.has(ingredientId);

/**
 * 别名索引：把食材 id、正式名、别名统一映射到规范 id。
 * 先登记的键优先，避免不同食材共用别名时互相覆盖。
 */
const aliasToId: Record<string, string> = {};

ingredients.forEach((item) => {
  [item.name, ...item.aliases].forEach((key) => {
    if (!aliasToId[key]) {
      aliasToId[key] = item.id;
    }
  });
});

/** 把任意食材 id / 正式名 / 别名归一为食材库中的规范 id */
export function resolveIngredientId(raw: string): string | undefined {
  if (ingredientMap[raw]) return raw;
  return aliasToId[raw];
}

/** 归一、去重并丢弃食材库中已不存在的 id，供推荐与详情共用 */
export function normalizeIngredientIds(ids: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  ids.forEach((raw) => {
    const id = resolveIngredientId(raw);
    if (id && !seen.has(id)) {
      seen.add(id);
      result.push(id);
    }
  });
  return result;
}
